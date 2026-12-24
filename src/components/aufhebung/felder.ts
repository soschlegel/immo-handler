// Felder des Aufhebungsvertrags (Paket „kuendigung“). Namen = Schema in src/lib/aufhebung/angaben.ts.

import type { FeldDefinition } from "@/components/formular/typen";
import type { Aufhebungsangaben } from "@/lib/aufhebung/angaben";
import { EINHEIT_ART_TEXT, EINHEIT_ARTEN } from "@/lib/nutzung";

const nr = (n: number, i: number) => (n > 1 ? ` ${i + 1}` : "");

export function aufhebungFelder(a: Aufhebungsangaben): FeldDefinition[] {
  const v = a.vermieter.length;
  const m = a.mieter.length;
  return [
    { name: "ende", beschriftung: "Ende des Mietverhältnisses", typ: "datum", pflicht: true, abschnitt: "Ende und Rückgabe" },
    { name: "rueckgabeAm", beschriftung: "Rückgabe spätestens am", typ: "datum", pflicht: true, hinweis: "Mietsache und alle Schlüssel" },
    {
      name: "ausgleich",
      beschriftung: "Ausgleichszahlung",
      typ: "auswahl",
      abschnitt: "Weitere Vereinbarungen",
      breit: true,
      optionen: [
        { wert: "KEINER", text: "keine" },
        { wert: "MIETER", text: "Vermieter zahlt an den Mieter" },
        { wert: "VERMIETER", text: "Mieter zahlt an den Vermieter" },
      ],
    },
    { name: "ausgleichBetrag", beschriftung: "Betrag", typ: "euro", pflicht: true, nurWenn: { feld: "ausgleich", werte: ["MIETER", "VERMIETER"] } },
    { name: "ausgleichFaelligAm", beschriftung: "Fällig am", typ: "datum", pflicht: true, nurWenn: { feld: "ausgleich", werte: ["MIETER", "VERMIETER"] } },
    { name: "einbauten", beschriftung: "Einbauten und Renovierung", typ: "textbereich", breit: true, hinweis: "Optional. Steht wörtlich als eigener Paragraph im Vertrag." },
    { name: "sonstiges", beschriftung: "Sonstige Vereinbarungen", typ: "textbereich", breit: true, hinweis: "Optional. Steht wörtlich im Vertrag und wird nicht geprüft." },
    ...a.vermieter.flatMap((_, i): FeldDefinition[] => [
      { name: `vermieter.${i}.name`, beschriftung: `Vermieter${nr(v, i)}`, pflicht: true, ...(i === 0 ? { abschnitt: "Parteien" } : {}) },
      { name: `vermieter.${i}.vertreter`, beschriftung: `Vertreten durch${v > 1 ? ` (Vermieter ${i + 1})` : ""}` },
      { name: `vermieter.${i}.anschrift`, beschriftung: `Anschrift des Vermieters${nr(v, i)}`, typ: "textbereich", pflicht: true, breit: true },
    ]),
    ...a.mieter.map((_, i): FeldDefinition => ({ name: `mieter.${i}.name`, beschriftung: `Mieter${nr(m, i)}`, pflicht: true, ...(v === 0 && i === 0 ? { abschnitt: "Parteien" } : {}) })),
    { name: "art", beschriftung: "Art der Mietsache", typ: "auswahl", abschnitt: "Mietverhältnis", optionen: EINHEIT_ARTEN.map((x) => ({ wert: x, text: EINHEIT_ART_TEXT[x] })) },
    { name: "bezeichnung", beschriftung: "Bezeichnung", pflicht: true },
    { name: "strasse", beschriftung: "Straße, Hausnummer, Zusatz", pflicht: true, breit: true },
    { name: "plz", beschriftung: "PLZ", pflicht: true },
    { name: "ort", beschriftung: "Ort", pflicht: true },
    { name: "mietbeginn", beschriftung: "Beginn des Mietverhältnisses", typ: "datum", pflicht: true },
    { name: "mietvertragVom", beschriftung: "Mietvertrag vom", typ: "datum", hinweis: "Optional, Datum der Unterschrift" },
    { name: "abschlussOrt", beschriftung: "Ort der Unterschrift", abschnitt: "Unterschrift" },
    { name: "abschlussDatum", beschriftung: "Datum", typ: "datum", hinweis: "Leer = im PDF von Hand eintragen" },
  ];
}

/** Angaben als Formularwerte („vermieter.0.name“). */
export function aufhebungFormularWerte(a: Aufhebungsangaben): Record<string, string> {
  const { version: _, vermieter, mieter, ...rest } = a;
  void _;
  const aus: Record<string, string> = { ...rest };
  vermieter.forEach((v, i) => Object.entries(v).forEach(([k, w]) => (aus[`vermieter.${i}.${k}`] = w)));
  mieter.forEach((m, i) => (aus[`mieter.${i}.name`] = m.name));
  return aus;
}
