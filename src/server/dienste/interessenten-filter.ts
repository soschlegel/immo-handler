// Filter der Interessenten (Seite /interessenten, REST, MCP): Stand (oder „offen“/„beendet“) und Ort. Dazu die Filter der Einladungslinks
// (Seite /interessenten/links). Reine Funktionen; den Bereich der Person hängen interessenten.ts und interessenten-linkliste.ts an.

import type { Prisma } from "@/generated/prisma/client";
import { TAG_MS } from "@/lib/datum";
import { BEENDET, INTERESSENT_STAENDE, LINK_BALD_TAGE, LINK_BEENDET_TAGE, PHASEN, type InteressentPhase, type InteressentStand } from "@/lib/interessenten/arten";
import { phaseErlaubt } from "@/lib/interessenten/regeln";
import { EingabeFehler } from "@/server/access/fehler";
import { leseFinanzOrt, type FinanzOrt } from "./finanz-ort";

export interface InteressentenFilter {
  stand?: InteressentStand | "offen" | "beendet";
  ort?: FinanzOrt;
  neuvermietungId?: string;
  seite?: number;
  proSeite?: number;
  offset?: number;
}

export const OFFENER_INTERESSENT = { stand: { notIn: [...BEENDET] } } satisfies Prisma.InteressentWhereInput;

export function interessentenBedingung(f: InteressentenFilter): Prisma.InteressentWhereInput {
  const und: Prisma.InteressentWhereInput[] = [];
  if (f.stand === "offen") und.push(OFFENER_INTERESSENT);
  else if (f.stand === "beendet") und.push({ stand: { in: [...BEENDET] } });
  else if (f.stand) und.push({ stand: f.stand });
  if (f.neuvermietungId) und.push({ neuvermietungId: f.neuvermietungId });
  if (f.ort) und.push(f.ort.art === "wohnung" ? { wohnungId: f.ort.id } : { wohnung: { wohnobjektId: f.ort.id } });
  return und.length ? { AND: und } : {};
}

type Roh = Record<string, unknown>;
const textAus = (roh: Roh, k: string) => (typeof roh[k] === "string" ? (roh[k] as string).trim() : "");

/** Ort, Neuvermietung und Seite: dieselben Felder für Interessenten und Links. */
function leseGemeinsames(roh: Roh, f: { ort?: FinanzOrt; neuvermietungId?: string; seite?: number }, fehler: Record<string, string>): void {
  const neuvermietung = textAus(roh, "neuvermietung");
  if (neuvermietung) f.neuvermietungId = neuvermietung.slice(0, 50);
  const ort = { ort: textAus(roh, "ort"), wohnobjektId: textAus(roh, "wohnobjekt"), wohnungId: textAus(roh, "wohnung") };
  if (ort.ort || ort.wohnobjektId || ort.wohnungId) {
    try {
      f.ort = leseFinanzOrt(ort);
    } catch {
      fehler.ort = "Höchstens ein Ort: wohnobjekt oder wohnung (Id).";
    }
  }
  if (/^\d{1,6}$/.test(textAus(roh, "seite"))) f.seite = Number(textAus(roh, "seite"));
}

/** Leere Werte gelten als nicht gesetzt; Ungültiges → EingabeFehler. */
export function leseInteressentenFilter(roh: Roh): InteressentenFilter {
  const fehler: Record<string, string> = {};
  const f: InteressentenFilter = {};
  const stand = textAus(roh, "stand");
  if (stand) {
    if (stand === "offen" || stand === "beendet" || (INTERESSENT_STAENDE as readonly string[]).includes(stand)) f.stand = stand as InteressentenFilter["stand"];
    else fehler.stand = `Bitte offen, beendet oder ${INTERESSENT_STAENDE.join(", ")} angeben.`;
  }
  leseGemeinsames(roh, f, fehler);
  if (Object.keys(fehler).length > 0) throw new EingabeFehler(fehler, Object.values(fehler)[0]);
  return f;
}

// --- Einladungslinks ----------------------------------------------------------------------------------------------

export interface LinkFilter {
  ort?: FinanzOrt;
  neuvermietungId?: string;
  phase?: InteressentPhase;
  /** „bald“: läuft in den nächsten Tagen ab; „gesperrt“: zu viele falsche PINs */
  zustand?: "bald" | "gesperrt";
  /** auch abgelaufene, widerrufene und nicht mehr passende der letzten 30 Tage */
  auchBeendete?: boolean;
  /** ohne die offenen Links der Einheiten */
  nurPersoenliche?: boolean;
  seite?: number;
  proSeite?: number;
  offset?: number;
}

/** Gültig: nicht widerrufen, nicht abgelaufen, Phase passt zum Stand (wie `ladeGueltigen` im öffentlichen Weg). */
export function gueltigerLink(jetzt: Date): Prisma.InteressentLinkWhereInput {
  return {
    widerrufenAm: null,
    laeuftAbAm: { gt: jetzt },
    OR: [
      { interessentId: null, phase: "BESICHTIGUNG" },
      ...PHASEN.map((phase) => ({ phase, interessent: { stand: { in: INTERESSENT_STAENDE.filter((s) => phaseErlaubt(phase, s)) } } })),
    ],
  };
}

export function linkBedingung(f: LinkFilter, jetzt: Date): Prisma.InteressentLinkWhereInput {
  const und: Prisma.InteressentLinkWhereInput[] = [];
  const seit = new Date(jetzt.getTime() - LINK_BEENDET_TAGE * TAG_MS);
  und.push(f.auchBeendete ? { OR: [{ widerrufenAm: null }, { widerrufenAm: { gt: seit } }], laeuftAbAm: { gt: seit } } : gueltigerLink(jetzt));
  if (f.zustand === "bald") und.push(gueltigerLink(jetzt), { laeuftAbAm: { lte: new Date(jetzt.getTime() + LINK_BALD_TAGE * TAG_MS) } });
  if (f.zustand === "gesperrt") und.push({ pinGesperrtAm: { not: null } });
  if (f.phase) und.push({ phase: f.phase });
  if (f.nurPersoenliche) und.push({ interessentId: { not: null } });
  if (f.neuvermietungId) und.push({ neuvermietungId: f.neuvermietungId });
  if (f.ort) und.push(f.ort.art === "wohnung" ? { wohnungId: f.ort.id } : { wohnung: { wohnobjektId: f.ort.id } });
  return { AND: und };
}

export function leseLinkFilter(roh: Roh): LinkFilter {
  const fehler: Record<string, string> = {};
  const f: LinkFilter = {};
  const phase = textAus(roh, "phase");
  if (phase) {
    if ((PHASEN as readonly string[]).includes(phase)) f.phase = phase as InteressentPhase;
    else fehler.phase = `Bitte ${PHASEN.join(", ")} angeben.`;
  }
  const zustand = textAus(roh, "zustand");
  if (zustand) {
    if (zustand === "bald" || zustand === "gesperrt") f.zustand = zustand;
    else fehler.zustand = "Bitte bald oder gesperrt angeben.";
  }
  const beendete = textAus(roh, "beendete");
  f.auchBeendete = beendete === "1" || beendete === "true" || roh.beendete === true;
  leseGemeinsames(roh, f, fehler);
  if (Object.keys(fehler).length > 0) throw new EingabeFehler(fehler, Object.values(fehler)[0]);
  return f;
}
