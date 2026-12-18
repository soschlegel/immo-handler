// Formularfelder der Stammdaten (Namen wie in src/server/dienste/schemata.ts).

import type { FeldDefinition } from "@/components/formular/typen";
import type { AuswahlOption } from "@/components/ui/auswahl";

export const HAUSVERWALTUNG_FELDER: FeldDefinition[] = [
  { name: "name", beschriftung: "Name", pflicht: true, breit: true },
  { name: "ansprechpartner", beschriftung: "Ansprechpartner" },
  { name: "email", beschriftung: "E-Mail", typ: "email" },
  { name: "telefon", beschriftung: "Telefon", typ: "tel" },
  { name: "anschrift", beschriftung: "Anschrift", typ: "textbereich", breit: true },
  { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true },
];

export function wohnobjektFelder(hausverwaltungen: AuswahlOption[]): FeldDefinition[] {
  return [
    { name: "name", beschriftung: "Name", pflicht: true, platzhalter: "z. B. Haus am See", breit: true },
    { name: "strasse", beschriftung: "Straße und Hausnummer", pflicht: true, breit: true },
    { name: "plz", beschriftung: "PLZ", pflicht: true },
    { name: "ort", beschriftung: "Ort", pflicht: true },
    { name: "baujahr", beschriftung: "Baujahr", typ: "zahl" },
    {
      name: "hausverwaltungId",
      beschriftung: "Hausverwaltung",
      typ: "auswahl",
      optionen: hausverwaltungen,
      leer: "Keine",
    },
    { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true },
  ];
}

export const WOHNUNG_FELDER: FeldDefinition[] = [
  { name: "bezeichnung", beschriftung: "Bezeichnung", pflicht: true, platzhalter: "z. B. WE 3" },
  { name: "lage", beschriftung: "Lage", platzhalter: "z. B. 2. OG links" },
  { name: "wohnflaecheQm", beschriftung: "Wohnfläche (m²)", typ: "zahl" },
  { name: "zimmer", beschriftung: "Zimmer", typ: "zahl" },
  { name: "wegNummer", beschriftung: "Nummer laut Teilungserklärung" },
  { name: "miteigentumsanteil", beschriftung: "Miteigentumsanteil", platzhalter: "z. B. 125/10.000" },
  { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true },
];

export const KAUF_FELDER: FeldDefinition[] = [
  { name: "kaufdatum", beschriftung: "Kaufdatum", typ: "datum" },
  { name: "kaufpreis", beschriftung: "Kaufpreis (€)", typ: "euro" },
  { name: "notar", beschriftung: "Notar", breit: true },
  { name: "grundbuch", beschriftung: "Grundbuch", typ: "textbereich", hinweis: "Amtsgericht, Blatt, Flurstück", breit: true },
];

export const MIETVERHAELTNIS_FELDER: FeldDefinition[] = [
  { name: "beginn", beschriftung: "Beginn", typ: "datum", pflicht: true },
  { name: "ende", beschriftung: "Ende", typ: "datum", hinweis: "Leer lassen, wenn unbefristet" },
  { name: "kaltmiete", beschriftung: "Kaltmiete (€ im Monat)", typ: "euro", pflicht: true },
  { name: "nebenkostenVorauszahlung", beschriftung: "Nebenkosten-Vorauszahlung (€ im Monat)", typ: "euro" },
  { name: "kaution", beschriftung: "Kaution (€)", typ: "euro" },
  { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true },
];

export const BEENDEN_FELDER: FeldDefinition[] = [
  { name: "ende", beschriftung: "Letzter Tag des Mietverhältnisses", typ: "datum", pflicht: true, breit: true },
];
