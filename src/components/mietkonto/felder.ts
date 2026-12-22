// Formularfelder des Mietkontos (Paket „mietkonto“; Namen wie in den Schemata der Dienste).

import type { FeldDefinition } from "@/components/formular/typen";
import { MIETSTUFE_GRUENDE, MIETSTUFE_GRUND_TEXT } from "@/lib/mietkonto/stufen";

export const STUFE_FELDER: FeldDefinition[] = [
  { name: "gueltigAb", beschriftung: "Gilt ab", typ: "datum", pflicht: true },
  {
    name: "grund",
    beschriftung: "Grund",
    typ: "auswahl",
    optionen: MIETSTUFE_GRUENDE.map((g) => ({ wert: g, text: MIETSTUFE_GRUND_TEXT[g] })),
    pflicht: true,
  },
  { name: "kaltmiete", beschriftung: "Kaltmiete im Monat", typ: "euro", pflicht: true },
  { name: "nebenkostenVorauszahlung", beschriftung: "Nebenkosten-Vorauszahlung im Monat", typ: "euro" },
  { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true, platzhalter: "z. B. Erhöhungsschreiben vom 15.01., Zustimmung am 02.02." },
];

/** Erste Stufe: Datum = Mietbeginn (fest), darum ohne Datumsfeld (das Datum kommt versteckt mit). */
export const ERSTE_STUFE_FELDER: FeldDefinition[] = STUFE_FELDER.filter((f) => f.name !== "gueltigAb");

export const MIETZAHLUNG_FELDER: FeldDefinition[] = [
  { name: "datum", beschriftung: "Datum der Zahlung", typ: "datum", pflicht: true },
  { name: "betrag", beschriftung: "Betrag", typ: "euro", pflicht: true, hinweis: "Die ganze Überweisung, z. B. die Warmmiete in einer Summe." },
  { name: "beschreibung", beschriftung: "Verwendungszweck", platzhalter: "Mietzahlung", breit: true },
];

export const ANPASSUNG_FELDER: FeldDefinition[] = [
  { name: "monat", beschriftung: "Monat", pflicht: true, platzhalter: "z. B. 2026-03", hinweis: "Monat als JJJJ-MM oder ein Tag darin (TT.MM.JJJJ)." },
  { name: "kaltmiete", beschriftung: "Kaltmiete in diesem Monat", typ: "euro", pflicht: true },
  { name: "nebenkostenVorauszahlung", beschriftung: "Vorauszahlung in diesem Monat", typ: "euro", pflicht: true },
  { name: "grund", beschriftung: "Grund", pflicht: true, breit: true, platzhalter: "z. B. Mietminderung 20 % wegen Heizungsausfall" },
];

export const SCHONFRIST_FELDER: FeldDefinition[] = [
  {
    name: "schonfristTage",
    beschriftung: "Schonfrist in Tagen",
    typ: "zahl",
    pflicht: true,
    hinweis: "So viele Tage nach der Fälligkeit zählt ein offener Betrag als Rückstand (0 bis 60).",
  },
];
