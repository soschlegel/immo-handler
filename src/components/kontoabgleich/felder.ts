// Felder der Dialoge im Kontoabgleich (Paket „konto“). Keine Client-Datei: Server-Komponenten bauen damit die
// Formulare.

import type { OrtsOption } from "@/lib/orts-optionen";
import type { FeldDefinition } from "@/components/formular/typen";
import type { AuswahlOption } from "@/components/ui/auswahl";
import { BUCHUNGS_KATEGORIEN, KATEGORIE_BEZEICHNUNG } from "@/lib/finanzen";
import { AUFTEIL_REGEL_TEXT, AUFTEIL_REGELN, AUFTEILBARE_KATEGORIEN } from "@/lib/kontoabgleich/aufteilung";

export const MERKEN_FELD: FeldDefinition = {
  name: "merken",
  beschriftung: "Zuordnung merken",
  typ: "schalter",
  hinweis: "IBAN bzw. Vertragsnummer oder Kassenzeichen merken – gleichartige Umsätze bucht die App künftig ohne Rückfrage.",
  breit: true,
};

/** Paket „konto2“: bei „möglicherweise schon gebucht“ nur mit ausdrücklicher Bestätigung buchen. */
export const TROTZDEM_FELD: FeldDefinition = {
  name: "trotzdem",
  beschriftung: "Geprüft: trotzdem buchen",
  typ: "schalter",
  hinweis: "Nur ankreuzen, wenn die vorhandene Buchung bzw. der Jahresbetrag etwas anderes ist – sonst lieber verknüpfen.",
  breit: true,
};

export const SONDERUMLAGE_KATEGORIE: FeldDefinition = {
  name: "kategorie",
  beschriftung: "Kategorie",
  typ: "auswahl",
  optionen: [
    { wert: "INSTANDHALTUNG", text: "Instandhaltung (Erhaltungsaufwand)" },
    { wert: "HAUSGELD", text: "Hausgeld" },
  ],
  pflicht: true,
  breit: true,
  hinweis: "Steuerlich hängt die Einordnung vom Zweck ab (Erhaltung, Modernisierung, Zuführung zur Rücklage).",
};

export const ARTEN_ANDERS: AuswahlOption[] = [
  { wert: "MIETE", text: "Mietzahlung (Monat für Monat)" },
  { wert: "MIETE_MIT_NACHZAHLUNG", text: "Miete mit Nachzahlung" },
  { wert: "NK_ABRECHNUNG", text: "Nebenkostenabrechnung (Nachzahlung/Erstattung)" },
  { wert: "DARLEHEN", text: "Darlehensrate (Zins und Tilgung)" },
  { wert: "HAUSGELD", text: "Hausgeld" },
  { wert: "SONDERUMLAGE", text: "Sonderumlage" },
  { wert: "WEG_ERGEBNIS", text: "Abrechnungsergebnis der Hausverwaltung" },
  { wert: "GRUNDSTEUER", text: "Grundsteuer" },
  { wert: "KAUTION", text: "Kaution (Einzahlung bzw. Rückzahlung, keine Buchung)" },
  { wert: "BUCHUNG", text: "Andere Buchung (Kategorie wählen)" },
];

const MIT_MV = ["MIETE", "MIETE_MIT_NACHZAHLUNG", "NK_ABRECHNUNG", "KAUTION"];
const MIT_ORT = ["HAUSGELD", "SONDERUMLAGE", "WEG_ERGEBNIS", "GRUNDSTEUER", "BUCHUNG"];

export function andereZuordnungFelder(o: { mvs: OrtsOption[]; darlehen: AuswahlOption[]; orte: OrtsOption[]; art: string }): FeldDefinition[] {
  return [
    { name: "art", beschriftung: "Art", typ: "auswahl", optionen: ARTEN_ANDERS, pflicht: true, breit: true },
    { name: "mietverhaeltnisId", beschriftung: "Mietverhältnis", typ: "ort", optionen: o.mvs, auswahlTitel: "Mietverhältnis wählen", breit: true, nurWenn: { feld: "art", werte: MIT_MV } },
    { name: "nachzahlung", beschriftung: "davon Nachzahlung", typ: "euro", nurWenn: { feld: "art", werte: ["MIETE_MIT_NACHZAHLUNG"] }, hinweis: "Der Rest ist Miete." },
    { name: "darlehenId", beschriftung: "Darlehen", typ: "auswahl", optionen: o.darlehen, leer: "– bitte wählen –", breit: true, nurWenn: { feld: "art", werte: ["DARLEHEN"] } },
    { name: "zins", beschriftung: "Zins", typ: "euro", nurWenn: { feld: "art", werte: ["DARLEHEN"] } },
    { name: "tilgung", beschriftung: "Tilgung", typ: "euro", nurWenn: { feld: "art", werte: ["DARLEHEN"] } },
    { name: "ort", beschriftung: "Einheit bzw. Ort", typ: "ort", optionen: o.orte, breit: true, nurWenn: { feld: "art", werte: MIT_ORT }, hinweis: "Hausgeld, Sonderumlage, Abrechnungsergebnis und Grundsteuer an einer Einheit." },
    {
      name: "kategorie",
      beschriftung: "Kategorie",
      typ: "auswahl",
      optionen: BUCHUNGS_KATEGORIEN.map((k) => ({ wert: k, text: KATEGORIE_BEZEICHNUNG[k] })),
      leer: "– bitte wählen –",
      nurWenn: { feld: "art", werte: ["BUCHUNG", "SONDERUMLAGE"] },
      hinweis: o.art === "SONDERUMLAGE" ? "Sonderumlage: Instandhaltung oder Hausgeld." : undefined,
    },
    MERKEN_FELD,
    { ...TROTZDEM_FELD, hinweis: "Nur nötig, wenn die App für dieses Ziel „möglicherweise schon gebucht“ meldet." },
  ];
}

export const UEBERGEHEN_FELDER: FeldDefinition[] = [
  {
    name: "regel",
    beschriftung: "Als Regel merken",
    typ: "auswahl",
    leer: "Nein, nur diesen Umsatz",
    optionen: [
      { wert: "GEGENSEITE", text: "Diese Gegenseite nie mehr vorschlagen" },
      { wert: "IBAN", text: "Diese IBAN nie mehr vorschlagen" },
      { wert: "STICHWORT", text: "Stichwort im Verwendungszweck" },
    ],
    breit: true,
  },
  { name: "stichwort", beschriftung: "Stichwort", platzhalter: "z. B. Habenzins", breit: true, nurWenn: { feld: "regel", werte: ["STICHWORT"] } },
];

export function hinterlegenFelder(ziele: OrtsOption[]): FeldDefinition[] {
  return [
    {
      name: "art",
      beschriftung: "Art",
      typ: "auswahl",
      pflicht: true,
      optionen: [
        { wert: "MIETVERHAELTNIS", text: "IBAN eines Mieters bzw. Zahlers" },
        { wert: "DARLEHEN", text: "IBAN eines Darlehens" },
        { wert: "HAUSGELD", text: "Vertragsnummer der Hausverwaltung" },
        { wert: "GRUNDSTEUER", text: "Kassenzeichen der Grundsteuer" },
      ],
      breit: true,
    },
    { name: "ziel", beschriftung: "Gehört zu", typ: "ort", optionen: ziele, auswahlTitel: "Zuordnen zu …", pflicht: true, breit: true, hinweis: "Mietverhältnis, Darlehen bzw. Einheit passend zur Art." },
    { name: "iban", beschriftung: "IBAN", platzhalter: "DE…", hinweis: "Gespeichert wird nur ein Schlüssel, angezeigt Länderkennung und die letzten vier Stellen." },
    { name: "schluessel", beschriftung: "Vertragsnummer bzw. Kassenzeichen", nurWenn: { feld: "art", werte: ["HAUSGELD", "GRUNDSTEUER"] } },
    { name: "betrag", beschriftung: "Bisheriges Hausgeld", typ: "euro", nurWenn: { feld: "art", werte: ["HAUSGELD"] }, hinweis: "Hausgeld und Rücklage zusammen, wie überwiesen." },
  ];
}

/** Orte, die das Formular „Aufteilung hinterlegen“ anbietet (weitere entstehen beim Aufteilen eines Umsatzes). */
export const AUFTEILUNG_ORTE = 4;

/** Paket „abgleich“: ein Kassenzeichen für mehrere Einheiten, ohne dafür einen Umsatz zu buchen. */
export function aufteilungHinterlegenFelder(orte: OrtsOption[]): FeldDefinition[] {
  return [
    { name: "schluessel", beschriftung: "Kassenzeichen bzw. Nummer", breit: true, platzhalter: "wie im Verwendungszweck", hinweis: "Umsätze mit diesem Wert im Verwendungszweck kommen mit fertiger Aufteilung in die Prüfliste." },
    { name: "iban", beschriftung: "IBAN der Gegenseite", platzhalter: "DE…", breit: true, hinweis: "Optional. Gespeichert wird nur ein Schlüssel; erst mit der IBAN bucht die App eine passende offene Rate selbst." },
    { name: "kategorie", beschriftung: "Kategorie", typ: "auswahl", optionen: AUFTEILBARE_KATEGORIEN.map((k) => ({ wert: k, text: KATEGORIE_BEZEICHNUNG[k] })), pflicht: true },
    {
      name: "regel",
      beschriftung: "Regel",
      typ: "auswahl",
      pflicht: true,
      optionen: AUFTEIL_REGELN.filter((r) => r !== "FEST").map((r) => ({ wert: r, text: AUFTEIL_REGEL_TEXT[r] })),
      hinweis: "Feste Anteile lassen sich danach über „Bearbeiten“ eintragen.",
    },
    ...Array.from({ length: AUFTEILUNG_ORTE }, (_, i): FeldDefinition => ({ name: `ort.${i}`, beschriftung: `Ort ${i + 1}`, typ: "ort", optionen: orte, auswahlTitel: "Ort wählen", breit: true, pflicht: i < 2 })),
  ];
}

export const REGEL_FELDER: FeldDefinition[] = [
  {
    name: "art",
    beschriftung: "Art",
    typ: "auswahl",
    pflicht: true,
    optionen: [
      { wert: "STICHWORT", text: "Stichwort im Verwendungszweck" },
      { wert: "IBAN", text: "IBAN der Gegenseite" },
    ],
    breit: true,
  },
  { name: "wert", beschriftung: "Stichwort bzw. IBAN", pflicht: true, breit: true, platzhalter: "z. B. Abgeltungsteuer" },
];

/** Paket „aufteilen“: gemerkte Aufteilung bearbeiten; feste Anteile je Teil in Promille (nur bei Regel „feste Anteile“). */
export function aufteilungFelder(orte: string[]): FeldDefinition[] {
  return [
    { name: "kategorie", beschriftung: "Kategorie", typ: "auswahl", optionen: AUFTEILBARE_KATEGORIEN.map((k) => ({ wert: k, text: KATEGORIE_BEZEICHNUNG[k] })), pflicht: true },
    {
      name: "regel",
      beschriftung: "Regel",
      typ: "auswahl",
      optionen: AUFTEIL_REGELN.map((r) => ({ wert: r, text: AUFTEIL_REGEL_TEXT[r] })),
      pflicht: true,
      hinweis: "Nach Jahres-Grundsteuer bucht die App die offene Rate sofort, wenn alles passt; sonst immer Vorschlag.",
    },
    { name: "schluessel", beschriftung: "Nur mit diesem Wert im Verwendungszweck", breit: true, hinweis: "Optional, z. B. das Kassenzeichen." },
    ...orte.map((o, i): FeldDefinition => ({ name: `promille.${i}`, beschriftung: `Anteil ${o} (Promille)`, typ: "zahl", nurWenn: { feld: "regel", werte: ["FEST"] } })),
  ];
}
