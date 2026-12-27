// Maße, Farben und Typen des PDF-Satzes (Paket „pflege3“: aus satz.ts gelöst; dort weitergereicht).

/** Seitenränder in Punkt (1 pt = 1/72 Zoll; A4 = 595,28 × 841,89 pt). */
export const RAND = { top: 74, bottom: 70, left: 64, right: 64 } as const;
export const RAND_UNTEN_OHNE_FUSSZEILE = 50;

export const FARBE = {
  text: "#1b1b1b",
  gedaempft: "#5a5a5a",
  linie: "#9a9a9a",
  flaeche: "#f1f1f1",
} as const;

export const GROESSE = { text: 9.8, klein: 8.3, ueberschrift1: 11.2, ueberschrift2: 10.2, titel: 16 } as const;
export const ZEILENABSTAND = 2.2;

export interface SatzOptionen {
  wasserzeichen?: string;
  /** Titel in den Dokument-Metadaten (wird in der Titelleiste des Betrachters angezeigt). */
  titel: string;
  /** Kopfzeile der ersten Seiten (bis `beginneAbschnitt` eine andere setzt). */
  kopfzeile: string;
  /** Text links in der Fußzeile, z. B. Stand einer Vorlage. */
  fusszeile?: string;
  /** Seiten des ersten Abschnitts zählen für „Seite x von y“ mit (Standard: ja). */
  nummeriert?: boolean;
  /** Seitenzahl rechts in der Kopfzeile, ohne Fußzeile (Schreiben an Mieter, Paket „schreiben2“). */
  seiteOben?: boolean;
  autor?: string;
  thema?: string;
  stichwoerter?: string;
  /** Sprache des Dokuments (Standard „de-DE“). */
  sprache?: string;
  /** Erstellungszeitpunkt in den Metadaten (Standard: jetzt; für Tests fest setzbar). */
  erstelltAm?: Date;
}

export interface SeitenRahmen {
  /** blasser Schriftzug schräg über die Seite, z. B. „ENTWURF“ */
  wasserzeichen?: string;
  kopfzeile: string;
  fusszeile?: string;
  nummeriert: boolean;
  seiteOben?: boolean;
}

export interface TabellenSpalte {
  titel?: string;
  /** Anteil an der Breite (wird auf die Summe aller Anteile bezogen). */
  anteil: number;
  ausrichtung?: "left" | "right" | "center";
  fett?: boolean;
}

export interface TabellenDefinition {
  spalten: TabellenSpalte[];
  zeilen: string[][];
  /** Kopfzeile aus den Spaltentiteln (Standard: wenn eine Spalte einen Titel hat); wiederholt sich je Seite. */
  kopf?: boolean;
  /** Linien um die Zellen (Standard: ja). Ohne Rahmen eignet sich die Tabelle für Angaben „Bezeichnung: Wert“. */
  rahmen?: boolean;
  groesse?: number;
  /**
   * Nummern (ab 0) der Zeilen in fetter Schrift, z. B. Summen (Paket „steuer2“). Ist die letzte Zeile fett, steht sie nie
   * allein auf einer neuen Seite.
   */
  fettZeilen?: readonly number[];
  /** Einzug links in Punkt (z. B. bündig mit dem Text eines Absatzes mit Randmarke). */
  einzug?: number;
}

export interface UnterschriftsFeld {
  /** Rolle unter der Linie, z. B. „Vermieter“. */
  beschriftung: string;
  /** Name unter der Rolle. */
  name?: string;
  /** Vorbelegter Text über der Linie, z. B. Ort und Datum. */
  vorbelegt?: string;
  /** Gezeichnete Unterschrift (PNG oder JPEG), proportional in die freie Fläche über der Linie gesetzt. */
  bild?: Uint8Array;
  /** Größte Fläche des Bildes in Punkt; ohne Angabe füllt es das Feld (gezeichnete Unterschriften der Übergabe). */
  bildMax?: { maxBreite: number; maxHoehe: number };
}

/** Größte Fläche eines hinterlegten Unterschriftsbilds in Punkt (rund 4,6 × 1,4 cm), in Briefen wie im Mietangebot. */
export const UNTERSCHRIFT_MASSE = { maxBreite: 130, maxHoehe: 40 } as const;

export interface AbsatzOptionen {
  /** Randmarke links, z. B. „(1)“ oder „•“; der Text steht hängend eingerückt daneben. */
  marke?: string;
  einzug?: number;
  fett?: boolean;
  groesse?: number;
  farbe?: string;
  ausrichtung?: "left" | "justify" | "center" | "right";
  abstandDanach?: number;
}

/**
 * Ein Teil eines Blocks, der zusammengehalten wird (`PdfSatz.zusammenhalten`, Paket „umbruch“): z. B. letzter
 * Absatz, Grußformel und Namen, oder Überschrift, Satz davor und Unterschriftsfelder.
 */
export type BlockTeil =
  | { art: "absatz"; text: string; optionen?: AbsatzOptionen }
  | { art: "ueberschrift"; text: string; ebene?: 1 | 2 }
  | { art: "abstand"; pt: number }
  /** Bild links am Rand, proportional in `maxBreite` × `maxHoehe` Punkt (Paket „unterschrift“) */
  | { art: "bild"; daten: Uint8Array; maxBreite: number; maxHoehe: number }
  | { art: "unterschriften"; felder: UnterschriftsFeld[]; spalten?: number; hoehe?: number };

/** Ein Bild in einer Bilderreihe; ohne lesbare `daten` erscheint ein Kasten mit `platzhalter`. */
export interface BildKachel {
  daten?: Uint8Array;
  beschriftung?: string;
  /** Text im Platzhalter-Kasten (z. B. „WebP-Foto nicht eingebettet“), wenn `daten` fehlen oder nicht lesbar sind. */
  platzhalter?: string;
}

export interface BilderReiheOptionen {
  /** Bilder je Zeile (Standard 3). */
  spalten?: number;
  /** Höchste Bildhöhe in Punkt (Standard 150). */
  maxHoehe?: number;
}

export interface OffenesBild {
  bild: unknown;
  breite: number;
  hoehe: number;
}

export const PLATZHALTER_HOEHE = 70;
