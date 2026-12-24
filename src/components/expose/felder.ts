// Formularfelder des Reiters „Exposé“ (Namen wie in src/server/dienste/expose-schemata.ts).

import type { FeldDefinition } from "@/components/formular/typen";
import { datumZuEingabe } from "@/lib/datum";
import { EFFIZIENZKLASSEN, ENERGIEAUSWEIS_ART_TEXT, ENERGIEAUSWEIS_ARTEN, ENERGIETRAEGER_VORSCHLAEGE } from "@/lib/expose";
import { centZuEingabe } from "@/lib/geld";

export const EXPOSE_TEXT_FELDER: FeldDefinition[] = [
  { name: "ueberschrift", beschriftung: "Überschrift", breit: true, abschnitt: "Texte", hinweis: "Leer = Vorschlag aus Art, Zimmern und Ort" },
  { name: "beschreibung", beschriftung: "Objektbeschreibung", typ: "textbereich", breit: true, hinweis: "Leerzeile = neuer Absatz. Keine Angaben zu Mietern." },
  { name: "ausstattungText", beschriftung: "Ausstattung (Text)", typ: "textbereich", breit: true },
  { name: "lageText", beschriftung: "Lage", typ: "textbereich", breit: true },
  { name: "sonstiges", beschriftung: "Sonstiges", typ: "textbereich", breit: true },
];

export const EXPOSE_ANGEBOT_FELDER: FeldDefinition[] = [
  { name: "kaltmiete", beschriftung: "Kaltmiete (monatlich)", typ: "euro", abschnitt: "Angebot" },
  { name: "nebenkosten", beschriftung: "Nebenkosten-Vorauszahlung", typ: "euro" },
  { name: "kaution", beschriftung: "Kaution", typ: "euro" },
  { name: "freiAb", beschriftung: "Frei ab", typ: "datum", hinweis: "Leer = nach Vereinbarung" },
  { name: "kontaktName", beschriftung: "Kontakt: Name", abschnitt: "Kontakt", hinweis: "Leer = Vermieter laut Eigentümern" },
  { name: "kontaktTelefon", beschriftung: "Kontakt: Telefon", typ: "tel" },
  { name: "kontaktEmail", beschriftung: "Kontakt: E-Mail", typ: "email" },
  {
    name: "rundgangUrl",
    abschnitt: "3D-Rundgang",
    beschriftung: "Link zum 3D-Rundgang",
    platzhalter: "https://…",
    hinweis: "Nur https; erscheint im PDF als Link und QR-Code",
  },
];

/** Werte fürs Formular; leere Felder mit Vorschlägen aus den Daten. */
export function exposeWerte(
  e: {
    ueberschrift: string | null;
    beschreibung: string | null;
    ausstattungText: string | null;
    lageText: string | null;
    sonstiges: string | null;
    kaltmieteCent: number | null;
    nebenkostenCent: number | null;
    kautionCent: number | null;
    freiAb: Date | null;
    kontaktName: string | null;
    kontaktTelefon: string | null;
    kontaktEmail: string | null;
    rundgangUrl: string | null;
    freieMerkmale: string[];
  },
  v: { kaltmieteCent: number | null; nebenkostenCent: number | null; kautionCent: number | null },
): Record<string, string> {
  return {
    ueberschrift: e.ueberschrift ?? "",
    beschreibung: e.beschreibung ?? "",
    ausstattungText: e.ausstattungText ?? "",
    lageText: e.lageText ?? "",
    sonstiges: e.sonstiges ?? "",
    kaltmiete: centZuEingabe(e.kaltmieteCent ?? v.kaltmieteCent),
    nebenkosten: centZuEingabe(e.nebenkostenCent ?? v.nebenkostenCent),
    kaution: centZuEingabe(e.kautionCent ?? v.kautionCent),
    freiAb: datumZuEingabe(e.freiAb),
    kontaktName: e.kontaktName ?? "",
    kontaktTelefon: e.kontaktTelefon ?? "",
    kontaktEmail: e.kontaktEmail ?? "",
    rundgangUrl: e.rundgangUrl ?? "",
    freieMerkmale: e.freieMerkmale.join("\n"),
  };
}

export const ENERGIEAUSWEIS_FELDER: FeldDefinition[] = [
  {
    name: "liegtVor",
    beschriftung: "Energieausweis",
    typ: "auswahl",
    optionen: [
      { wert: "ja", text: "liegt vor" },
      { wert: "nein", text: "liegt noch nicht vor" },
    ],
    breit: true,
    hinweis: "„Liegt noch nicht vor“ steht so im Exposé; weitere Angaben entfallen.",
  },
  {
    name: "art",
    beschriftung: "Art des Ausweises",
    typ: "auswahl",
    leer: "– bitte wählen –",
    optionen: ENERGIEAUSWEIS_ARTEN.map((a) => ({ wert: a, text: ENERGIEAUSWEIS_ART_TEXT[a] })),
    nurWenn: { feld: "liegtVor", werte: ["ja"] },
  },
  {
    name: "kennwert",
    beschriftung: "Endenergiebedarf bzw. -verbrauch",
    typ: "zahl",
    hinweis: "kWh/(m²·a) laut Ausweis",
    nurWenn: { feld: "liegtVor", werte: ["ja"] },
  },
  {
    name: "energietraeger",
    beschriftung: "Wesentlicher Energieträger der Heizung",
    hinweis: `wie im Ausweis, z. B. ${ENERGIETRAEGER_VORSCHLAEGE.slice(0, 4).join(", ")}`,
    nurWenn: { feld: "liegtVor", werte: ["ja"] },
  },
  { name: "baujahr", beschriftung: "Baujahr laut Ausweis", typ: "zahl", nurWenn: { feld: "liegtVor", werte: ["ja"] } },
  {
    name: "effizienzklasse",
    beschriftung: "Energieeffizienzklasse",
    typ: "auswahl",
    leer: "– keine (älterer Ausweis) –",
    optionen: EFFIZIENZKLASSEN.map((k) => ({ wert: k, text: k })),
    nurWenn: { feld: "liegtVor", werte: ["ja"] },
  },
  { name: "gueltigBis", beschriftung: "Gültig bis", typ: "datum", nurWenn: { feld: "liegtVor", werte: ["ja"] } },
  { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true },
];

export function energieausweisWerte(
  a: {
    liegtVor: boolean;
    art: string | null;
    kennwert: string | null;
    energietraeger: string | null;
    baujahr: number | null;
    effizienzklasse: string | null;
    gueltigBis: Date | null;
    notiz: string | null;
  } | null,
  baujahr: number | null,
): Record<string, string> {
  if (!a) return { liegtVor: "ja", baujahr: baujahr === null ? "" : String(baujahr) };
  return {
    liegtVor: a.liegtVor ? "ja" : "nein",
    art: a.art ?? "",
    kennwert: a.kennwert ? a.kennwert.replace(".", ",") : "",
    energietraeger: a.energietraeger ?? "",
    baujahr: a.baujahr === null ? "" : String(a.baujahr),
    effizienzklasse: a.effizienzklasse ?? "",
    gueltigBis: datumZuEingabe(a.gueltigBis),
    notiz: a.notiz ?? "",
  };
}
