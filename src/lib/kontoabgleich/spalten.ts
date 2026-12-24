// Spalten eines Kontoauszugs zuordnen (Paket „konto“). Reine Funktionen.
//
// Regeln:
// - Bekannte Kopfzeilen werden automatisch zugeordnet: das Format des Exports aus Finanzblick und gängige deutsche
//   (und einige englische) Bezeichnungen. Verglichen wird ohne Groß-/Kleinschreibung, Umlaute als ae/oe/ue/ss, ohne
//   Satzzeichen.
// - Pflicht sind Buchungsdatum und Betrag – als eine Spalte „Betrag“ (mit Vorzeichen, optional mit einer Spalte
//   „Soll/Haben“ als Kennzeichen S/H) oder als zwei Spalten „Soll“ und „Haben“.
// - Fehlt eine Pflichtangabe oder ist eine Spalte doppelt belegt, ordnet der Anwender die Spalten einmal von Hand zu;
//   die App merkt sich die Zuordnung als Profil zur Kopfzeile (Signatur `kopfSignatur`).

export const FELDER = [
  "buchungsdatum",
  "wertstellung",
  "gegenseite",
  "zweck",
  "buchungstext",
  "betrag",
  "soll",
  "haben",
  "sollHaben",
  "iban",
  "bic",
  "konto",
  "kategorie",
] as const;
export type Feld = (typeof FELDER)[number];

export const FELD_BEZEICHNUNG: Record<Feld, string> = {
  buchungsdatum: "Buchungsdatum",
  wertstellung: "Wertstellung",
  gegenseite: "Name der Gegenseite",
  zweck: "Verwendungszweck",
  buchungstext: "Buchungstext",
  betrag: "Betrag (mit Vorzeichen)",
  soll: "Soll (Ausgang)",
  haben: "Haben (Eingang)",
  sollHaben: "Kennzeichen Soll/Haben",
  iban: "IBAN der Gegenseite",
  bic: "BIC der Gegenseite",
  konto: "Eigenes Konto (IBAN)",
  kategorie: "Kategorie der Banking-App",
};

export type Zuordnung = Partial<Record<Feld, number>>;

/** Vergleichsform eines Spaltennamens. */
export function normalisiereKopf(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]/g, "");
}

const SYNONYME: Record<Feld, readonly string[]> = {
  buchungsdatum: ["buchungsdatum", "buchungstag", "buchung", "datum", "buchungsdat", "date", "bookingdate", "transaktionsdatum"],
  wertstellung: ["wertstellungsdatum", "wertstellung", "valuta", "valutadatum", "wertstellungstag", "valuedate"],
  gegenseite: [
    "empfaenger",
    "beguenstigterzahlungspflichtiger",
    "zahlungspflichtigerbeguenstigter",
    "auftraggeberbeguenstigter",
    "beguenstigterauftraggeber",
    "nameauftraggeberbeguenstigter",
    "zahlungsempfaengerin",
    "zahlungsempfaenger",
    "auftraggeber",
    "name",
    "gegenkonto",
    "nameempfaengerzahlungspflichtiger",
    "zahlungsbeteiligter",
    "payee",
    "counterparty",
  ],
  zweck: ["verwendungszweck", "buchungsdetails", "zweck", "vwz", "beschreibung", "reference", "purpose", "description"],
  buchungstext: ["buchungstext", "umsatzart", "vorgang", "transaktionstyp", "buchungsart"],
  betrag: ["betrag", "betrageur", "umsatz", "umsatzineur", "betragineur", "amount", "betrageuro"],
  soll: ["soll", "solleur", "ausgang", "lastschrift", "belastung", "debit"],
  haben: ["haben", "habeneur", "eingang", "gutschrift", "credit"],
  sollHaben: ["sollhaben", "sh"],
  iban: ["iban", "kontonummeriban", "ibanauftraggeber", "ibanzahlungsbeteiligter", "ibangegenkonto", "gegenkontoiban", "kontonummer", "ibanempfaenger"],
  bic: ["bic", "bicswift", "bicauftraggeber", "biczahlungsbeteiligter", "swift"],
  konto: ["konto", "auftragskonto", "eigeneiban", "eigeneskonto", "kontoiban", "ibanauftragskonto"],
  kategorie: ["kategorie", "category"],
};

const SUCHE = new Map<string, Feld>();
for (const feld of FELDER) for (const s of SYNONYME[feld]) if (!SUCHE.has(s)) SUCHE.set(s, feld);

/** Zahl der Zellen, die einen bekannten Spaltennamen tragen (für die Suche nach der Kopfzeile). */
export function kopfTreffer(zellen: readonly string[]): number {
  return zellen.filter((z) => SUCHE.has(normalisiereKopf(z))).length;
}

/** Automatische Zuordnung über die bekannten Namen (erste passende Spalte je Feld). */
export function ordneSpaltenZu(kopf: readonly string[]): Zuordnung {
  const z: Zuordnung = {};
  kopf.forEach((name, i) => {
    const feld = SUCHE.get(normalisiereKopf(name));
    if (feld && z[feld] === undefined) z[feld] = i;
  });
  return z;
}

export interface ZuordnungsPruefung {
  ok: boolean;
  fehlt: string[];
}

/** Prüft eine Zuordnung (automatisch oder von Hand) gegen die Spaltenzahl. */
export function pruefeZuordnung(z: Zuordnung, spalten: number): ZuordnungsPruefung {
  const fehlt: string[] = [];
  const belegt = new Map<number, Feld>();
  for (const feld of FELDER) {
    const i = z[feld];
    if (i === undefined) continue;
    if (!Number.isInteger(i) || i < 0 || i >= spalten) fehlt.push(`${FELD_BEZEICHNUNG[feld]}: Spalte gibt es nicht`);
    else if (belegt.has(i)) fehlt.push(`${FELD_BEZEICHNUNG[feld]}: Spalte schon für ${FELD_BEZEICHNUNG[belegt.get(i)!]} gewählt`);
    else belegt.set(i, feld);
  }
  if (z.buchungsdatum === undefined) fehlt.push(FELD_BEZEICHNUNG.buchungsdatum);
  const betrag = z.betrag !== undefined || (z.soll !== undefined && z.haben !== undefined);
  if (!betrag) fehlt.push("Betrag (oder Soll und Haben)");
  return { ok: fehlt.length === 0, fehlt };
}

/** Signatur einer Kopfzeile (für das Profil): normalisierte Namen mit „|“. */
export function kopfSignatur(kopf: readonly string[]): string {
  return kopf.map(normalisiereKopf).join("|");
}
