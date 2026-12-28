// Übergabeprotokoll (Paket „Zähler und Übergabeprotokoll“): Arten, Zustände, Vorschläge für Räume und Schlüssel,
// Voraussetzungen zum Abschließen. Reine Funktionen.

import { MAX_SCHLUESSEL, type Schluesselangabe } from "./schluessel";

export const UEBERGABE_ARTEN = ["EINZUG", "AUSZUG"] as const;
export type UebergabeArt = (typeof UEBERGABE_ARTEN)[number];

export const UEBERGABE_ART_BEZEICHNUNG: Record<UebergabeArt, string> = { EINZUG: "Einzug", AUSZUG: "Auszug" };

export const RAUM_ZUSTAENDE = ["IN_ORDNUNG", "GEBRAUCHSSPUREN", "MANGEL"] as const;
export type RaumZustand = (typeof RAUM_ZUSTAENDE)[number];

export const ZUSTAND_BEZEICHNUNG: Record<RaumZustand, string> = {
  IN_ORDNUNG: "In Ordnung",
  GEBRAUCHSSPUREN: "Gebrauchsspuren",
  MANGEL: "Mangel",
};

/** Grenzen je Protokoll. */
export const MAX_RAEUME = 30;
export { MAX_SCHLUESSEL };
export const MAX_FOTOS = 40;
export const MAX_FOTO_GROESSE = 25 * 1024 * 1024;
/** Unterschrift als PNG aus dem Zeichenfeld; mehr ist für ein Bild dieser Größe nicht nötig. */
export const MAX_UNTERSCHRIFT_GROESSE = 2 * 1024 * 1024;
export const MAX_ZIMMER_VORSCHLAG = 20;

export interface Raum {
  name: string;
  zustand: RaumZustand;
  beschreibung: string | null;
}

export interface Schluessel {
  art: string;
  anzahl: number;
  notiz: string | null;
}

/** Erfasster Zählerstand im Protokoll; beim Abschluss kommen die Angaben des Zählers dazu (unveränderlich). */
export interface Zaehlerangabe {
  zaehlerId: string;
  stand: string;
  notiz: string | null;
  art?: string;
  nummer?: string;
  einheit?: string;
  lage?: string | null;
}

/**
 * Räume aus der Wohnung: „Zimmer 1 … n“ (n = Zimmerzahl abgerundet, mindestens 1), dazu Küche, Bad, Flur. Beim
 * Stellplatz bzw. der Garage (Paket „Häuser“) nur ein Eintrag „Stellplatz / Garage“.
 */
export function raumVorschlag(zimmer: number | null | undefined, art?: string): Raum[] {
  if (art === "STELLPLATZ") return [{ name: "Stellplatz / Garage", zustand: "IN_ORDNUNG", beschreibung: null }];
  const n = Math.min(Math.max(Math.floor(Number(zimmer) || 0), 1), MAX_ZIMMER_VORSCHLAG);
  const namen = [...Array.from({ length: n }, (_, i) => `Zimmer ${i + 1}`), "Küche", "Bad", "Flur"];
  return namen.map((name) => ({ name, zustand: "IN_ORDNUNG", beschreibung: null }));
}

/** Übliche Schlüsselarten, Anzahl zunächst 0 (wird erfasst; Einträge mit 0 entfallen beim Speichern). */
export const SCHLUESSEL_ARTEN = ["Haustür", "Wohnungstür", "Briefkasten", "Keller", "Garage / Stellplatz"] as const;

/**
 * Schlüssel eines neuen Protokolls (Paket „schluessel“): die an der Einheit gepflegten, sonst die üblichen Arten mit 0. `nurArten`: Anzahl 0
 * auch bei gepflegten – für Einträge ohne Menschen vor Ort (Key), damit keine ungezählte Zahl im Protokoll steht.
 */
export function schluesselVorschlag(derEinheit: readonly Schluesselangabe[] = [], nurArten = false): Schluessel[] {
  if (derEinheit.length > 0) return derEinheit.map(({ art, anzahl }) => ({ art, anzahl: nurArten ? 0 : anzahl, notiz: null }));
  return SCHLUESSEL_ARTEN.map((art) => ({ art, anzahl: 0, notiz: null }));
}

/**
 * Schlüssel für die Aufnahme (Paket „navigation“): die üblichen Arten in fester Reihenfolge, mit gespeicherter Anzahl
 * und Notiz, dahinter eigene Arten. Gespeichert werden nur Arten mit Anzahl > 0; ohne diese Ergänzung wären die
 * Vorgaben nach dem Neuladen verschwunden. Höchstens `MAX_SCHLUESSEL` Zeilen; gespeicherte gehen vor. „Haustürschlüssel“ gilt als „Haustür“ und
 * behält seinen Namen; jede gespeicherte Zeile erscheint genau einmal.
 */
export function schluesselMitVorgabe<T extends Schluessel>(gespeichert: readonly T[]): Schluessel[] {
  const schluessel = (art: string) => art.trim().toLocaleLowerCase("de").replace(/[\s-]*schlüssel$/, "");
  const vorgabe: Schluessel[] = SCHLUESSEL_ARTEN.map((art) => gespeichert.find((g) => schluessel(g.art) === schluessel(art)) ?? { art, anzahl: 0, notiz: null });
  const eigene = gespeichert.filter((g) => !vorgabe.includes(g));
  const alle: Schluessel[] = [...vorgabe, ...eigene];
  while (alle.length > MAX_SCHLUESSEL) {
    const leer = alle.findLastIndex((z) => z.anzahl === 0 && !gespeichert.includes(z as T));
    if (leer < 0) break;
    alle.splice(leer, 1);
  }
  return alle;
}

/** Schritte der Aufnahme in der Adresse (`?schritt=schluessel`), damit Neuladen im Schritt bleibt. */
export const AUFNAHME_SCHRITTE = ["angaben", "zaehler", "schluessel", "raeume", "zusammenfassung", "unterschriften"] as const;

/** Index des Schritts aus der Adresse; Unbekanntes führt auf den ersten Schritt. */
export function schrittAusAdresse(wert: string | null | undefined): number {
  const i = AUFNAHME_SCHRITTE.findIndex((s) => s === wert);
  return i < 0 ? 0 : i;
}

export interface AbschlussStand {
  datum: Date | null;
  zaehlerangaben: readonly Zaehlerangabe[];
  keineZaehler: boolean;
  unterschriftVermieterSha: string | null;
  unterschriftVermieterName: string | null;
  unterschriftMieterSha: string | null;
  unterschriftMieterName: string | null;
  /** Unterschriften liegen auf Papier vor (Hinweistext angegeben): dann sind gezeichnete Unterschriften nicht nötig. */
  papier?: boolean;
}

/**
 * Was zum Abschließen noch fehlt (leer = bereit): Datum, mindestens ein Zählerstand oder ausdrücklich „keine Zähler“,
 * beide Unterschriften mit Namen – oder der Hinweis, dass die Unterschriften auf Papier vorliegen.
 */
export function fehltZumAbschluss(p: AbschlussStand): string[] {
  const fehlt: string[] = [];
  if (!p.datum) fehlt.push("Datum der Übergabe");
  if (p.zaehlerangaben.length === 0 && !p.keineZaehler) fehlt.push("mindestens ein Zählerstand oder „keine Zähler“");
  if (p.papier) return fehlt;
  if (!p.unterschriftVermieterSha) fehlt.push("Unterschrift Vermieter");
  if (!p.unterschriftVermieterName?.trim()) fehlt.push("Name Vermieter");
  if (!p.unterschriftMieterSha) fehlt.push("Unterschrift Mieter");
  if (!p.unterschriftMieterName?.trim()) fehlt.push("Name Mieter");
  return fehlt;
}

/** Anzahl der Räume mit Mangel (für Zusammenfassung und Listen). */
export function anzahlMaengel(raeume: readonly Raum[]): number {
  return raeume.filter((r) => r.zustand === "MANGEL").length;
}

/**
 * Neue Raumliste beim Speichern: `herkunft` je neuem Raum = Index in der alten Liste (oder null für neu). Liefert die
 * Zuordnung alter → neuer Index und die alten Indizes, die wegfallen.
 */
export function raumZuordnung(alteAnzahl: number, herkunft: readonly (number | null)[]): { neu: Map<number, number>; entfallen: number[] } {
  const neu = new Map<number, number>();
  herkunft.forEach((alt, i) => {
    if (alt !== null && alt >= 0 && alt < alteAnzahl && !neu.has(alt)) neu.set(alt, i);
  });
  const entfallen = Array.from({ length: alteAnzahl }, (_, i) => i).filter((i) => !neu.has(i));
  return { neu, entfallen };
}

/** Höchstlänge des Hinweises „Unterschriften liegen auf Papier vor“. */
export const MAX_PAPIER_HINWEIS = 1000;

/** Satz für Ansicht und PDF: „Auf Papier unterschrieben am … (siehe Dokument „…“).“ */
export function papierSatz(papier: { am: string; dokument: { titel: string } | null }): string {
  return `Auf Papier unterschrieben am ${papier.am}${papier.dokument ? ` (siehe Dokument „${papier.dokument.titel}“)` : ""}.`;
}
