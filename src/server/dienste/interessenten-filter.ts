// Filter der Interessenten (Seite /interessenten, REST, MCP): Stand (oder „offen“/„beendet“) und Ort. Reine Funktionen; den Bereich
// der Person hängt interessenten.ts an.

import type { Prisma } from "@/generated/prisma/client";
import { BEENDET, INTERESSENT_STAENDE, type InteressentStand } from "@/lib/interessenten/arten";
import { EingabeFehler } from "@/server/access/fehler";
import { leseFinanzOrt, type FinanzOrt } from "./finanz-ort";

export interface InteressentenFilter {
  stand?: InteressentStand | "offen" | "beendet";
  ort?: FinanzOrt;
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
  if (f.ort) und.push(f.ort.art === "wohnung" ? { wohnungId: f.ort.id } : { wohnung: { wohnobjektId: f.ort.id } });
  return und.length ? { AND: und } : {};
}

/** Leere Werte gelten als nicht gesetzt; Ungültiges → EingabeFehler. */
export function leseInteressentenFilter(roh: Record<string, unknown>): InteressentenFilter {
  const text = (k: string) => (typeof roh[k] === "string" ? (roh[k] as string).trim() : "");
  const fehler: Record<string, string> = {};
  const f: InteressentenFilter = {};
  const stand = text("stand");
  if (stand) {
    if (stand === "offen" || stand === "beendet" || (INTERESSENT_STAENDE as readonly string[]).includes(stand)) f.stand = stand as InteressentenFilter["stand"];
    else fehler.stand = `Bitte offen, beendet oder ${INTERESSENT_STAENDE.join(", ")} angeben.`;
  }
  const ort = { ort: text("ort"), wohnobjektId: text("wohnobjekt"), wohnungId: text("wohnung") };
  if (ort.ort || ort.wohnobjektId || ort.wohnungId) {
    try {
      f.ort = leseFinanzOrt(ort);
    } catch {
      fehler.ort = "Höchstens ein Ort: wohnobjekt oder wohnung (Id).";
    }
  }
  if (/^\d{1,6}$/.test(text("seite"))) f.seite = Number(text("seite"));
  if (Object.keys(fehler).length > 0) throw new EingabeFehler(fehler, Object.values(fehler)[0]);
  return f;
}
