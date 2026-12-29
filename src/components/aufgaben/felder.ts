// Auswahl-Optionen, Vorbelegungen und Anzeige-Helfer der Aufgaben (Namen wie in
// src/server/dienste/aufgaben-schemata.ts).

import { einheitAbschnittHref } from "@/lib/einheit-reiter";
import { objektAbschnittHref } from "@/lib/objekt-reiter";
import { ortOptionen } from "@/components/finanzen/felder";
import type { AuswahlOption } from "@/components/ui/auswahl";
import type { AbzeichenTon } from "@/components/ui/abzeichen";
import { AUFGABEN_PRIORITAETEN, AUFGABEN_STATUS, PRIORITAET_BEZEICHNUNG, STATUS_BEZEICHNUNG, type AufgabenPrioritaet, type AufgabenStatus } from "@/lib/aufgaben";
import type { OrtsOption } from "@/lib/orts-optionen";
import { datumZuEingabe, formatiereDatum } from "@/lib/datum";
import { istKontaktRolle, KONTAKT_ROLLE_BEZEICHNUNG, kontaktAnzeigeName } from "@/lib/kontakt-rolle";

/** Orte, Mietverhältnisse und Kontakte für den Aufgaben-Dialog (serialisierbar). */
export interface AufgabenOptionen {
  orte: OrtsOption[];
  /** Wohnobjekt je Ort („wohnung:id“ → Wohnobjekt-Id), um die Kontakte zu filtern */
  objektJeOrt: Record<string, string>;
  mvs: { id: string; wohnungId: string; text: string }[];
  /** ohne `wohnobjektIds` = allgemein, an jedem Ort wählbar */
  kontakte: { id: string; wohnobjektIds: string[]; allgemein: boolean; text: string }[];
}

export const STATUS_OPTIONEN: AuswahlOption[] = AUFGABEN_STATUS.map((s) => ({ wert: s, text: STATUS_BEZEICHNUNG[s] }));
/** Dringendste zuerst. */
export const PRIORITAET_OPTIONEN: AuswahlOption[] = [...AUFGABEN_PRIORITAETEN].reverse().map((p) => ({ wert: p, text: PRIORITAET_BEZEICHNUNG[p] }));

export const PRIORITAET_TON: Record<AufgabenPrioritaet, AbzeichenTon> = {
  NIEDRIG: "neutral",
  MITTEL: "neutral",
  HOCH: "warnung",
  DRINGEND: "fehler",
};

export const STATUS_TON: Record<AufgabenStatus, AbzeichenTon> = {
  OFFEN: "akzent",
  IN_ARBEIT: "akzent",
  WARTET: "neutral",
  ERLEDIGT: "erfolg",
};

export function aufgabenOptionen(a: {
  objekte: { id: string; name: string }[];
  wohnungen: { id: string; bezeichnung: string; wohnobjektId: string; wohnobjekt: { name: string } }[];
  mvs: { id: string; wohnungId: string; beginn: Date; ende: Date | null; mieter: { name: string }[] }[];
  kontakte: { id: string; wohnobjektIds: string[]; allgemein: boolean; name: string; firma: string | null; rolle: string }[];
}): AufgabenOptionen {
  const objektJeOrt: Record<string, string> = {};
  for (const o of a.objekte) objektJeOrt[`wohnobjekt:${o.id}`] = o.id;
  for (const w of a.wohnungen) objektJeOrt[`wohnung:${w.id}`] = w.wohnobjektId;
  return {
    orte: ortOptionen(a),
    objektJeOrt,
    mvs: a.mvs.map((m) => ({
      id: m.id,
      wohnungId: m.wohnungId,
      text: `${m.mieter.map((x) => x.name).join(", ") || "ohne Mieter"} (ab ${formatiereDatum(m.beginn)}${m.ende ? ` bis ${formatiereDatum(m.ende)}` : ""})`,
    })),
    // Kontakte des Objekts vor den allgemeinen
    kontakte: [...a.kontakte.filter((k) => !k.allgemein), ...a.kontakte.filter((k) => k.allgemein)].map((k) => ({
      id: k.id,
      wohnobjektIds: k.wohnobjektIds,
      allgemein: k.allgemein,
      text: `${kontaktText(k)}${k.allgemein ? " · allgemein" : ""}`,
    })),
  };
}

function kontaktText(k: { name: string; firma: string | null; rolle: string }): string {
  const rolle = istKontaktRolle(k.rolle) ? KONTAKT_ROLLE_BEZEICHNUNG[k.rolle] : k.rolle;
  return `${kontaktAnzeigeName(k)} (${rolle})`;
}

export function aufgabeWerte(a: {
  titel: string;
  beschreibung: string | null;
  status: string;
  prioritaet: string;
  kategorie: string | null;
  faelligAm: Date | null;
  mietverhaeltnisId: string | null;
  kontaktId: string | null;
  emailId: string | null;
}): Record<string, string> {
  return {
    titel: a.titel,
    beschreibung: a.beschreibung ?? "",
    status: a.status,
    prioritaet: a.prioritaet,
    kategorie: a.kategorie ?? "",
    faelligAm: datumZuEingabe(a.faelligAm),
    mietverhaeltnisId: a.mietverhaeltnisId ?? "",
    kontaktId: a.kontaktId ?? "",
    emailId: a.emailId ?? "",
  };
}

/** Link zu den Aufgaben am Ort einer Aufgabe. */
export function ortHref(x: { wohnobjektId: string | null; wohnungId: string | null }): string {
  return x.wohnungId ? einheitAbschnittHref(x.wohnungId, "aufgaben") : objektAbschnittHref(x.wohnobjektId!, "aufgaben");
}
