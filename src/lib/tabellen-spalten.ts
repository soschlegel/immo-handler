// Welche Spalte ab welcher Breite der Tabelle erscheint (Paket „optik“, Projektregel „Tabellenspalten über Container“).
// Unter 32 rem wird die Tabelle zur Kartenliste (`Tabelle karten`, `.karten` in globals.css). Neben dem Detailfeld ist die
// Liste bei Fenstern von 1280 bis 1536 px etwa 36 bis 47 rem breit: Dort stehen nur die Hauptspalten, alles andere erscheint
// unter dem Titel. Nebenspalten beginnen deshalb frühestens bei 48 rem. Reine Daten und Funktionen; die Klassen stehen
// ausgeschrieben da, damit Tailwind sie findet.

/** Darunter Karten statt Tabelle (rem). */
export const KARTEN_UNTER = 32;
/** Breite der Liste neben dem Detailfeld bei 1280 bis 1536 px Fenster (rem). */
export const NEBEN_DETAILFELD = { von: 36, bis: 47 } as const;

const KLASSEN = {
  32: { spalte: "hidden @lg:table-cell", darunter: "@lg:hidden" },
  48: { spalte: "hidden @3xl:table-cell", darunter: "@3xl:hidden" },
  56: { spalte: "hidden @4xl:table-cell", darunter: "@4xl:hidden" },
  72: { spalte: "hidden @6xl:table-cell", darunter: "@6xl:hidden" },
  80: { spalte: "hidden @7xl:table-cell", darunter: "@7xl:hidden" },
} as const;
export type SpaltenStufe = keyof typeof KLASSEN;

/** Zusätzliche Spalten je Liste mit der Breite (rem), ab der sie erscheinen; Hauptspalten stehen nicht hier. */
export const LISTEN = {
  buchungen: { datum: 32, ort: 56, beschreibung: 80, mieter: 80, beleg: 80, steuer: 80 },
  aufgaben: { faellig: 48, ort: 72, kategorie: 72, zustaendig: 72 },
  schaeden: { gemeldet: 48, ort: 56, handwerker: 72, termin: 72 },
  // Paket „interessenten“
  interessenten: { seit: 48, ort: 56, kontakt: 72, besichtigung: 72 },
  neuvermietungen: { angebot: 48, interessenten: 56, besichtigung: 72, zeitraum: 72 },
  einladungslinks: { ablauf: 48, ort: 56, gespeichert: 56, geoeffnet: 80, erzeugt: 80 },
  vertraege: { laufzeit: 56, art: 72, anbieter: 72, ort: 72 },
  darlehen: { zinsbindung: 48, ort: 56, betrag: 72, zinssatz: 72, rate: 72, laufzeit: 72 },
  grundsteuer: { aktenzeichen: 48 },
  dokumente: { datum: 32, kategorie: 56, ki: 72 },
  // Paket „dokumente“: Der Ort ist der Zweck der Liste und immer zu sehen.
  alleDokumente: { art: 56, datum: 56 },
  // Paket „mailversand“
  mails: { am: 32, an: 48, bezug: 72, person: 80 },
  eigentuemer: { kontakt: 48, anschrift: 72 },
  // Paket „kontakte“: Telefon und E-Mail sind der Zweck der Liste und stehen ohne eigene Spalte unter dem Namen.
  adressbuch: { telefon: 48, ort: 48, email: 56 },
  hausverwaltungen: { ansprechpartner: 48, kontakt: 56, anschrift: 72 },
  abschreibungen: { grundlage: 48 },
  wirtschaftsgueter: { grundlage: 48 },
  kilometersaetze: { mitgeliefert: 32 },
  ueberleitung: { betraege: 32 },
  einheitenAmObjekt: { kaltmiete: 32, flaeche: 48 },
} as const satisfies Record<string, Record<string, SpaltenStufe>>;

export type Liste = keyof typeof LISTEN;

/** Klasse einer Spalte: verborgen, bis die Tabelle breit genug ist. */
export function spalte<L extends Liste>(liste: L, name: keyof (typeof LISTEN)[L]): string {
  return KLASSEN[LISTEN[liste][name] as SpaltenStufe].spalte;
}

/** Gegenstück unter dem Titel: sichtbar, solange die Spalte verborgen ist. */
export function stattSpalte<L extends Liste>(liste: L, name: keyof (typeof LISTEN)[L]): string {
  return KLASSEN[LISTEN[liste][name] as SpaltenStufe].darunter;
}

/** Zusätzliche Spalten bei einer Breite der Tabelle (rem); unter 32 rem keine (Karten). */
export function sichtbareSpalten(liste: Liste, breiteRem: number): string[] {
  return Object.entries(LISTEN[liste])
    .filter(([, ab]) => breiteRem >= ab)
    .map(([name]) => name);
}
