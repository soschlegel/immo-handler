// Formularfelder der Stammdaten (Namen wie in src/server/dienste/schemata.ts).

import type { FeldDefinition } from "@/components/formular/typen";
import type { AuswahlOption } from "@/components/ui/auswahl";
import { BUNDESLAENDER } from "@/lib/kaufrechner/grunderwerbsteuer";

/** Bundesland (Paket „kaufrechner“: Vorgabe der Grunderwerbsteuer im Kaufrechner). */
export const BUNDESLAND_OPTIONEN: AuswahlOption[] = BUNDESLAENDER.map((b) => ({ wert: b.kuerzel, text: b.name }));

export const HAUSVERWALTUNG_FELDER: FeldDefinition[] = [
  { name: "name", beschriftung: "Name", pflicht: true, breit: true },
  { name: "ansprechpartner", beschriftung: "Ansprechpartner" },
  { name: "email", beschriftung: "E-Mail", typ: "email" },
  { name: "telefon", beschriftung: "Telefon", typ: "tel" },
  { name: "anschrift", beschriftung: "Anschrift", typ: "textbereich", breit: true },
  { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true },
];

/** Zusatzfelder eines Kaufkandidaten im Bearbeiten-Dialog. */
export const KANDIDAT_ZUSATZ_FELDER: FeldDefinition[] = [
  { name: "angebotspreis", beschriftung: "Angebotspreis", typ: "euro", abschnitt: "Kaufangebot" },
  { name: "anzeigeUrl", beschriftung: "Link zur Anzeige", platzhalter: "https://…", hinweis: "Nur https; wird nur gespeichert und als Link gezeigt.", breit: true },
];

export function wohnobjektFelder(hausverwaltungen: AuswahlOption[]): FeldDefinition[] {
  return [
    { name: "name", beschriftung: "Name", pflicht: true, platzhalter: "z. B. Haus am See", breit: true, abschnitt: "Name und Anschrift" },
    { name: "strasse", beschriftung: "Straße und Hausnummer", pflicht: true, breit: true },
    { name: "plz", beschriftung: "PLZ", pflicht: true },
    { name: "ort", beschriftung: "Ort", pflicht: true },
    { name: "baujahr", beschriftung: "Baujahr", typ: "zahl", abschnitt: "Gebäude und Verwaltung" },
    { name: "bundesland", beschriftung: "Bundesland", typ: "auswahl", optionen: BUNDESLAND_OPTIONEN, leer: "Nicht angegeben" },
    {
      name: "hausverwaltungId",
      beschriftung: "Hausverwaltung",
      typ: "auswahl",
      optionen: hausverwaltungen,
      leer: "Keine",
    },
    // Paket „schnell“: bewusste Auswahl ohne Vorgabe statt eines vorbelegten Hakens.
    {
      name: "weg",
      beschriftung: "Eigentümergemeinschaft (WEG)",
      typ: "auswahl",
      optionen: [
        { wert: "ja", text: "ja – Eigentumswohnung(en) in einer WEG" },
        { wert: "nein", text: "nein – das Gebäude gehört ganz Ihnen" },
      ],
      leer: "Bitte wählen",
      pflicht: true,
      hinweis: "Davon hängen Hausgeld-Abrechnung, Miteigentumsanteil und Nummer laut Teilungserklärung ab; ohne WEG entfallen sie.",
      breit: true,
    },
    {
      name: "meldebehoerdeUrl",
      beschriftung: "Link zum Onlinedienst der Meldebehörde",
      platzhalter: "https://…",
      hinweis: "Für die Wohnungsgeberbestätigung am Mietverhältnis. Nur https; die App zeigt den Link nur an.",
      breit: true,
      bereich: "mietverhaeltnisse",
    },
    {
      name: "entfernung",
      beschriftung: "Entfernung (einfach, km)",
      typ: "zahl",
      platzhalter: "z. B. 23",
      hinweis: "Von Ihrer Wohnung zum Objekt; Vorgabe für „Anfahrt erfassen“ an den Einheiten.",
      bereich: "steuerVermietung",
      abschnitt: "Weiteres",
    },
    { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true },
  ];
}

const ART_OPTIONEN: AuswahlOption[] = [
  { wert: "WOHNUNG", text: "Wohnung" },
  { wert: "HAUS", text: "Haus" },
  { wert: "STELLPLATZ", text: "Stellplatz / Garage" },
];

/**
 * Felder einer Einheit (Paket „Häuser“): Art; Wohnfläche und Zimmer nicht beim Stellplatz, Grundstücksfläche nur
 * beim Haus; Nummer laut Teilungserklärung und Miteigentumsanteil nur mit WEG.
 */
export function einheitFelder(weg: boolean): FeldDefinition[] {
  const wohnen = { feld: "art", werte: ["WOHNUNG", "HAUS"] };
  return [
    { name: "art", beschriftung: "Art", typ: "auswahl", optionen: ART_OPTIONEN, pflicht: true, abschnitt: "Einheit" },
    { name: "bezeichnung", beschriftung: "Bezeichnung", pflicht: true, platzhalter: "z. B. WE 3, Haus 2, Garage 1" },
    { name: "lage", beschriftung: "Lage", platzhalter: "z. B. 2. OG links" },
    {
      name: "anschriftStrasse",
      beschriftung: "Straße und Hausnummer der Einheit",
      platzhalter: "z. B. Lindenallee 12",
      hinweis: "Nur ausfüllen, wenn sie von der Anschrift des Wohnobjekts abweicht (z. B. Objekt „Lindenallee 12 + 14“).",
      abschnitt: "Anschrift in Schreiben",
      bereich: "mietverhaeltnisse",
    },
    { name: "anschriftZusatz", beschriftung: "Zusatz zur Anschrift", platzhalter: "z. B. App. 3", hinweis: "Steht in Schreiben an die Mieter hinter der Straße.", bereich: "mietverhaeltnisse" },
    { name: "wohnflaecheQm", beschriftung: "Wohnfläche (m²)", typ: "zahl", nurWenn: wohnen, abschnitt: "Größe" },
    { name: "zimmer", beschriftung: "Zimmer", typ: "zahl", nurWenn: wohnen },
    { name: "grundstuecksflaecheQm", beschriftung: "Grundstücksfläche (m²)", typ: "zahl", nurWenn: { feld: "art", werte: ["HAUS"] } },
    ...(weg
      ? ([
          { name: "wegNummer", beschriftung: "Nummer laut Teilungserklärung", abschnitt: "Teilungserklärung" },
          { name: "miteigentumsanteil", beschriftung: "Miteigentumsanteil", platzhalter: "z. B. 125/10.000" },
        ] satisfies FeldDefinition[])
      : []),
    { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true, abschnitt: "Weiteres" },
  ];
}

/** Selbstständiges Haus in einem Schritt (Wohnobjekt ohne WEG mit einer Einheit der Art Haus). */
export const HAUS_FELDER: FeldDefinition[] = [
  { name: "name", beschriftung: "Name", pflicht: true, platzhalter: "z. B. Haus am Waldrand", breit: true, abschnitt: "Name und Anschrift" },
  { name: "strasse", beschriftung: "Straße und Hausnummer", pflicht: true, breit: true },
  { name: "plz", beschriftung: "PLZ", pflicht: true },
  { name: "ort", beschriftung: "Ort", pflicht: true },
  { name: "baujahr", beschriftung: "Baujahr", typ: "zahl", abschnitt: "Gebäude" },
  { name: "wohnflaecheQm", beschriftung: "Wohnfläche (m²)", typ: "zahl" },
  { name: "zimmer", beschriftung: "Zimmer", typ: "zahl" },
  { name: "grundstuecksflaecheQm", beschriftung: "Grundstücksfläche (m²)", typ: "zahl" },
  {
    name: "selbstGenutztAb",
    beschriftung: "Selbst genutzt ab",
    abschnitt: "Nutzung und Notiz",
    typ: "datum",
    hinweis: "Leer lassen, wenn das Haus vermietet wird oder leer steht.",
    breit: true,
    bereich: "selbstnutzung",
  },
  { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true },
];

export const SELBSTNUTZUNG_FELDER: FeldDefinition[] = [
  { name: "beginn", beschriftung: "Selbst genutzt ab", typ: "datum", pflicht: true },
  { name: "ende", beschriftung: "bis", typ: "datum", hinweis: "Leer lassen, solange Sie selbst darin wohnen" },
  { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true },
];

export const KAUF_FELDER: FeldDefinition[] = [
  { name: "kaufdatum", beschriftung: "Kaufdatum", typ: "datum", abschnitt: "Kauf" },
  { name: "kaufpreis", beschriftung: "Kaufpreis (€)", typ: "euro" },
  { name: "notar", beschriftung: "Notar", breit: true },
  { name: "grundbuch", beschriftung: "Grundbuch", typ: "textbereich", hinweis: "Amtsgericht, Blatt, Flurstück", breit: true },
];

export const MIETVERHAELTNIS_FELDER: FeldDefinition[] = [
  { name: "beginn", beschriftung: "Beginn", typ: "datum", pflicht: true, abschnitt: "Mietzeit" },
  { name: "ende", beschriftung: "Ende", typ: "datum", hinweis: "Leer lassen, wenn unbefristet" },
  { name: "kaltmiete", beschriftung: "Kaltmiete (€ im Monat)", typ: "euro", pflicht: true, abschnitt: "Miete, Kaution und Personen" },
  { name: "nebenkostenVorauszahlung", beschriftung: "Nebenkosten-Vorauszahlung (€ im Monat)", typ: "euro" },
  { name: "kaution", beschriftung: "Kaution (€)", typ: "euro" },
  { name: "personen", beschriftung: "Personen im Haushalt", typ: "zahl", hinweis: "für die Nebenkostenabrechnung (Schlüssel „Personen“)" },
  {
    name: "anschriftNachAuszugStrasse",
    beschriftung: "Anschrift nach Auszug: Straße",
    abschnitt: "Anschrift nach Auszug",
    hinweis: "Schreiben und Abrechnungen nach dem Mietende gehen an diese Anschrift.",
    breit: true,
  },
  { name: "anschriftNachAuszugPlz", beschriftung: "PLZ (nach Auszug)" },
  { name: "anschriftNachAuszugOrt", beschriftung: "Ort (nach Auszug)" },
  { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true, abschnitt: "Weiteres" },
];

export const BEENDEN_FELDER: FeldDefinition[] = [
  { name: "ende", beschriftung: "Letzter Tag des Mietverhältnisses", typ: "datum", pflicht: true, breit: true },
];
