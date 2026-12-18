// Bezeichnungen und Formularfelder der Dokumente (Namen wie in src/server/dienste/dokument-schemata.ts).

import type { FeldDefinition } from "@/components/formular/typen";
import type { AuswahlOption } from "@/components/ui/auswahl";
import type { AbzeichenTon } from "@/components/ui/abzeichen";
import { datumZuEingabe } from "@/lib/datum";

export const KATEGORIE_BEZEICHNUNG: Record<string, string> = {
  KAUFVERTRAG: "Kaufvertrag",
  MIETVERTRAG: "Mietvertrag",
  KORRESPONDENZ: "Korrespondenz",
  ABRECHNUNG: "Abrechnung",
  RECHNUNG: "Rechnung",
  PROTOKOLL: "Protokoll",
  SONSTIGES: "Sonstiges",
};

export const KATEGORIE_OPTIONEN: AuswahlOption[] = Object.entries(KATEGORIE_BEZEICHNUNG).map(([wert, text]) => ({
  wert,
  text,
}));

export const KI_STATUS: Record<string, { text: string; ton: AbzeichenTon }> = {
  KEINE: { text: "nicht ausgewertet", ton: "neutral" },
  LAEUFT: { text: "KI läuft", ton: "akzent" },
  FERTIG: { text: "KI fertig", ton: "erfolg" },
  FEHLER: { text: "KI-Fehler", ton: "fehler" },
};

export function dokumentFelder(standardKategorie = "SONSTIGES"): FeldDefinition[] {
  return [
    {
      name: "titel",
      beschriftung: "Titel",
      hinweis: "Leer lassen, um den Dateinamen zu übernehmen",
      breit: true,
    },
    {
      name: "kategorie",
      beschriftung: "Kategorie",
      typ: "auswahl",
      optionen: [
        ...KATEGORIE_OPTIONEN.filter((o) => o.wert === standardKategorie),
        ...KATEGORIE_OPTIONEN.filter((o) => o.wert !== standardKategorie),
      ],
      pflicht: true,
    },
    { name: "datum", beschriftung: "Datum", typ: "datum", hinweis: "Datum des Schreibens" },
    { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true },
  ];
}

export function dokumentBearbeitenFelder(orte: AuswahlOption[]): FeldDefinition[] {
  return [
    { name: "titel", beschriftung: "Titel", pflicht: true, breit: true },
    { name: "kategorie", beschriftung: "Kategorie", typ: "auswahl", optionen: KATEGORIE_OPTIONEN, pflicht: true },
    { name: "datum", beschriftung: "Datum", typ: "datum" },
    { name: "ort", beschriftung: "Gehört zu", typ: "auswahl", optionen: orte, pflicht: true, breit: true },
    { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true },
    {
      name: "fuerMieter",
      beschriftung: "Für Mieter freigeben",
      typ: "schalter",
      breit: true,
      hinweis:
        "Nur am Mietverhältnis, an einer Nebenkostenabrechnung (sichtbar ab „Versendet“) und am Wohnobjekt (dort für alle Mieter des Objekts). Mieter sehen Titel und Datei, nie Notiz, Text oder KI-Ergebnis.",
    },
  ];
}

export function dokumentWerte(d: {
  titel: string;
  kategorie: string;
  datum: Date | null;
  notiz: string | null;
  fuerMieter: boolean;
}, ort: string): Record<string, string> {
  return {
    titel: d.titel,
    kategorie: d.kategorie,
    datum: datumZuEingabe(d.datum),
    notiz: d.notiz ?? "",
    ort,
    fuerMieter: d.fuerMieter ? "ja" : "nein",
  };
}

/** Dateigröße lesbar, z. B. „1,2 MB“. */
export function groesseText(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb).toLocaleString("de-DE")} KB`;
  return `${(kb / 1024).toLocaleString("de-DE", { maximumFractionDigits: 1 })} MB`;
}
