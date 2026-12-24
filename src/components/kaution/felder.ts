// Formularfelder der Kaution und des Mahnwesens (Paket „kaution“; Namen wie in den Schemata der Dienste).

import type { FeldDefinition } from "@/components/formular/typen";
import { ANLAGE_TEXT, BEWEGUNG_TEXT, EINBEHALT_GRUENDE, GRUND_TEXT, KAUTION_ANLAGEN } from "@/lib/kaution/regeln";
import { VERSAND_TEXT, VERSAND_WEGE } from "@/lib/mahnwesen/regeln";

export const ANGABEN_FELDER: FeldDefinition[] = [
  { name: "anlage", beschriftung: "Art der Kaution", typ: "auswahl", optionen: KAUTION_ANLAGEN.map((a) => ({ wert: a, text: ANLAGE_TEXT[a] })), pflicht: true },
  { name: "bank", beschriftung: "Bank", platzhalter: "z. B. Sparkasse Leipzig", nurWenn: { feld: "anlage", werte: ["KAUTIONSKONTO", "BUERGSCHAFT"] } },
  {
    name: "konto",
    beschriftung: "Konto (Bezeichnung oder Nummer)",
    platzhalter: "z. B. Mietkautionskonto 1234567",
    hinweis: "Bei einer Bürgschaft z. B. die Nummer der Urkunde.",
    nurWenn: { feld: "anlage", werte: ["KAUTIONSKONTO", "BUERGSCHAFT"] },
  },
  { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true },
];

/** Paket „kaution2“: als erledigt markieren (Datum und Begründung Pflicht). */
export const ERLEDIGT_FELDER: FeldDefinition[] = [
  { name: "datum", beschriftung: "Erledigt seit", typ: "datum", pflicht: true },
  { name: "grund", beschriftung: "Begründung", pflicht: true, platzhalter: "z. B. bar zurückgegeben bei der Übergabe", breit: true },
];

/** Grund mit Buchung (Rückfrage über den Schalter „Buchung anlegen“). */
const MIT_BUCHUNG = ["MIETE", "NEBENKOSTEN", "SCHADEN"];

export const BEWEGUNG_FELDER: FeldDefinition[] = [
  { name: "art", beschriftung: "Art", typ: "auswahl", optionen: (["EINZAHLUNG", "ZINSEN", "EINBEHALT", "RUECKZAHLUNG"] as const).map((a) => ({ wert: a, text: BEWEGUNG_TEXT[a] })), pflicht: true },
  { name: "datum", beschriftung: "Datum", typ: "datum", pflicht: true },
  { name: "betrag", beschriftung: "Betrag", typ: "euro", pflicht: true },
  {
    name: "grund",
    beschriftung: "Grund des Einbehalts",
    typ: "auswahl",
    optionen: EINBEHALT_GRUENDE.map((g) => ({ wert: g, text: GRUND_TEXT[g] })),
    leer: "bitte wählen",
    nurWenn: { feld: "art", werte: ["EINBEHALT"] },
  },
  { name: "text", beschriftung: "Text", platzhalter: "z. B. 2. Rate oder der Schaden", breit: true },
  {
    name: "buchungAnlegen",
    beschriftung: "Zugleich die Einnahme am Mietverhältnis buchen",
    hinweis:
      "Offene Miete → Buchung „Miete“, Nebenkosten-Nachzahlung → „Nebenkosten-Abrechnung“ (gleicht das Mietkonto aus), Schäden → „Sonstige“ (steuerrelevant; bitte prüfen). Beim vorläufigen Einbehalt und „Sonstiges“ entsteht keine Buchung.",
    typ: "schalter",
    breit: true,
    nurWenn: { feld: "art", werte: ["EINBEHALT"] },
  },
];
export const GRUENDE_MIT_BUCHUNG = MIT_BUCHUNG;

export const BEWEGUNG_AENDERN_FELDER: FeldDefinition[] = [
  { name: "datum", beschriftung: "Datum", typ: "datum", pflicht: true },
  { name: "betrag", beschriftung: "Betrag", typ: "euro", pflicht: true },
  { name: "text", beschriftung: "Text", breit: true },
];

export const MAHN_FELDER = (fristTage: number): FeldDefinition[] => [
  { name: "datum", beschriftung: "Datum des Schreibens", typ: "datum", pflicht: true },
  { name: "fristTage", beschriftung: "Zahlungsfrist in Tagen", typ: "zahl", pflicht: true, hinweis: `Vorgabe ${fristTage} Tage nach dem Datum des Schreibens.` },
  { name: "zusatz", beschriftung: "Zusatztext (optional)", typ: "textbereich", breit: true, hinweis: "Erscheint als eigener Absatz vor dem Schluss." },
];

export const VERSAND_FELDER: FeldDefinition[] = [
  { name: "versendetAm", beschriftung: "Versendet am", typ: "datum", pflicht: true },
  { name: "versandWeg", beschriftung: "Weg", typ: "auswahl", optionen: VERSAND_WEGE.map((w) => ({ wert: w, text: VERSAND_TEXT[w] })), pflicht: true },
];
