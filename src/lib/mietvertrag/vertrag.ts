// Datenstruktur des zusammengesetzten Vertragstexts und Hilfen für die Bausteine. Reine Funktionen.
// Alle Texte sind reiner Text (kein HTML); Vorschau und PDF setzen sie als Text.

import { formatiereDatum } from "@/lib/datum";
import { formatiereEuro } from "@/lib/geld";
import type { Angaben, Werte } from "./angaben";

export interface Tabelle {
  spalten: { titel: string; anteil: number; rechts?: boolean }[];
  zeilen: string[][];
}

export interface Absatz {
  text: string;
  /** Aufzählung unter dem Text. */
  liste?: string[];
  /** Tabelle unter dem Text. */
  tabelle?: Tabelle;
}

/** Ein Paragraph vor der Nummerierung. Verweise im Text: „{{§ id}}“. */
export interface Baustein {
  id: string;
  titel: string;
  absaetze: Absatz[];
}

export interface Paragraph extends Baustein {
  nummer: number;
}

export interface Vertrag {
  titel: string;
  /** Satz nach den Parteien (Vorgabe „schließen folgenden Mietvertrag:“; Paket „kuendigung“: Aufhebungsvertrag) */
  einleitung?: string;
  vorlage: { version: string; stand: string };
  /** Zeilen zu Vermieter und Mietern (Vorspann vor § 1). */
  parteien: { vermieter: string[]; mieter: string[][]; /** mehrere Vermieter (Paket „eigentuemer“) */ mehrereVermieter?: boolean };
  paragraphen: Paragraph[];
  anlagen: string[];
  abschluss: { ort: string; datum: string };
  unterschriften: { beschriftung: string; name: string }[];
  /** Pflichtangaben, die im Text als Lücke stehen (nur Vorschau; beim Erzeugen muss die Liste leer sein). */
  luecken: string[];
}

/** Kontext für die Bausteine: Werte, Angaben und Formatierer, die fehlende Angaben als Lücke vermerken. */
export class Kontext {
  readonly luecken: string[] = [];
  constructor(
    readonly w: Werte,
    private readonly lueckenWort = "fehlt",
  ) {}

  get a(): Angaben {
    return this.w.angaben;
  }

  /** Text oder sichtbare Lücke „[fehlt: …]“. */
  t(wert: string | null | undefined, bezeichnung: string): string {
    const s = (wert ?? "").trim();
    if (s) return s;
    this.luecken.push(bezeichnung);
    return `[${this.lueckenWort}: ${bezeichnung}]`;
  }

  euro(cent: number | null, bezeichnung: string): string {
    return cent === null ? this.t(null, bezeichnung) : formatiereEuro(cent);
  }

  datum(d: Date | null, bezeichnung: string): string {
    return d === null ? this.t(null, bezeichnung) : formatiereDatum(d);
  }

  /** Mietsache ist ein Haus (Vorlage 1.1); sonst bleibt der Text bei „die Wohnung“. */
  get haus(): boolean {
    return this.a.mietsache.art === "HAUS";
  }

  /** „die Wohnung“ bzw. „das Haus“ (Nominativ und Akkusativ sind gleich). */
  get einheit(): string {
    return this.haus ? "das Haus" : "die Wohnung";
  }

  /** wie `einheit`, am Satzanfang */
  get Einheit(): string {
    return this.haus ? "Das Haus" : "Die Wohnung";
  }

  /** Mehrere Mieter? (für Singular/Plural nur, wo es den Sinn ändert) */
  get mehrereMieter(): boolean {
    return this.a.mieter.length > 1;
  }
}

/** Verweis auf einen anderen Paragraphen im Text eines Bausteins. */
export const verweis = (id: string) => `{{§ ${id}}}`;

const VERWEIS = /\{\{§ ([a-zA-Z]+)\}\}/g;

/**
 * Nummeriert die vorhandenen Bausteine fortlaufend ab 1 und ersetzt die Verweise. Ein Verweis auf einen
 * entfallenen Paragraphen ist ein Fehler der Vorlage und wirft.
 */
export function nummeriere(bausteine: Baustein[]): Paragraph[] {
  const nummern = new Map(bausteine.map((b, i) => [b.id, i + 1]));
  const ersetze = (s: string) =>
    ohneTrennung(
      s.replace(VERWEIS, (_, id: string) => {
        const n = nummern.get(id);
        if (!n) throw new Error(`Vorlage: Verweis auf den entfallenen Paragraphen „${id}“.`);
        return `§ ${n}`;
      }),
    );
  return bausteine.map((b, i) => ({
    ...b,
    nummer: i + 1,
    absaetze: b.absaetze.map((a) => ({
      ...a,
      text: ersetze(a.text),
      ...(a.liste ? { liste: a.liste.map(ersetze) } : {}),
    })),
  }));
}

/** Geschütztes Leerzeichen nach „§“, „Abs.“, „Nr.“, „Satz“ und vor „BGB“ u. ä., damit Verweise nicht umbrechen. */
export function ohneTrennung(s: string): string {
  return s.replace(/(§§?|Abs\.|Nr\.|Satz|Art\.) (?=\d)/g, "$1\u00a0").replace(/(\d[a-z]?) (?=(?:BGB|BetrKV|DSGVO)\b)/g, "$1\u00a0");
}

/** „(1)“, „(2)“ … vor Absätzen, wenn ein Paragraph mehr als einen Absatz hat. */
export function absatzMarke(p: Paragraph, index: number): string | undefined {
  return p.absaetze.length > 1 ? `(${index + 1})` : undefined;
}

/** Freitext in Absätze (Leerzeilen trennen) zerlegen. */
export function freitextAbsaetze(s: string): string[] {
  return s
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n/)
    .map((x) => x.replace(/\s*\n\s*/g, "\n").trim())
    .filter(Boolean);
}
