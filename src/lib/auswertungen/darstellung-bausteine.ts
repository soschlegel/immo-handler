// Bausteine der Darstellung einer Auswertung (Paket „auswertungen“): Typen, Texte und gemeinsame Tabellen. Reine Funktionen.

import { formatiereBp } from "@/lib/prozent";
import { euroText } from "@/lib/geld";
import type { DiagrammAngaben } from "./diagramm";
import type { Auswertung, Kennzahl } from "./typen";

export interface TabellenZeile {
  zellen: string[];
  fett?: boolean;
  /** Ziel der ersten Zelle (nur Seite) */
  href?: string;
}

export interface TabellenDaten {
  /** erste Spalte links, alle weiteren rechtsbündig; `text`: linksbündige Textspalte */
  spalten: { titel: string; text?: boolean }[];
  zeilen: TabellenZeile[];
}

export interface KennzahlKarte {
  titel: string;
  wert: string;
  zusatz?: string;
  /** Fehlendes statt eines Werts */
  fehlt?: string[];
}

export type Baustein =
  | { art: "kennzahlen"; eintraege: KennzahlKarte[] }
  | { art: "diagramm"; id: string; titel: string; text?: string; diagramm: DiagrammAngaben; tabelle?: TabellenDaten }
  | { art: "tabelle"; id: string; titel: string; text?: string; tabelle: TabellenDaten }
  | { art: "text"; titel?: string; saetze: string[] }
  | { art: "leer"; titel: string };

export interface Darstellung {
  titel: string;
  /** in welcher Sicht gerechnet ist */
  sicht: string;
  bausteine: Baustein[];
  /** Definitionen und Rechenwege, je ein Satz */
  erklaerungen: string[];
}

export const HINWEIS_KEINE_BERATUNG = "Auswertung der erfassten Buchungen, keine Steuerberatung.";
export const MONATE = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun", "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"];
export const STRICH = "–";

export const zinsText = (tausendstel: number) => `${(tausendstel / 1000).toFixed(3).replace(".", ",").replace(/0$/, "")}\u00a0%`;
export const bpText = (k: Kennzahl) => (k.wert === null ? STRICH : formatiereBp(k.wert, "zwei"));
export const centText = (k: Kennzahl) => (k.wert === null ? STRICH : euroText(k.wert));
export const jahrName = (jahr: number, a: Auswertung) => (a.laufendesJahr && jahr === a.wahl.bis ? `${jahr} (bis heute)` : String(jahr));

export function karte(titel: string, k: Kennzahl, text: (k: Kennzahl) => string, zusatz?: string): KennzahlKarte {
  return k.wert === null ? { titel, wert: STRICH, fehlt: k.fehlt, zusatz } : { titel, wert: text(k), zusatz };
}

/** Fehlendes einer Kennzahl je Grund gebündelt: „Kaufpreis: Lindenhof · WE 1, WE 2 und 3 weitere“ */
export function fehltText(fehlt: readonly string[], hoechstens = 3): string {
  const gruppen = new Map<string, string[]>();
  for (const f of fehlt) {
    const i = f.indexOf(": ");
    const [grund, ort] = i < 0 ? [f, null] : [f.slice(0, i), f.slice(i + 2)];
    gruppen.set(grund, [...(gruppen.get(grund) ?? []), ...(ort ? [ort] : [])]);
  }
  return [...gruppen]
    .map(([grund, orte]) => (orte.length === 0 ? grund : `${grund}: ${orte.slice(0, hoechstens).join(", ")}${orte.length > hoechstens ? ` und ${orte.length - hoechstens} weitere` : ""}`))
    .join("; ");
}

export const selbstText = (cent: number) => `Nicht mitgezählt: ${euroText(cent)} Ausgaben für Zeiten der Selbstnutzung. Mit ihnen ergibt sich die Summe der Buchungsliste.`;

/** Zeilen = Posten, Spalten = die letzten fünf Jahre und die Summe über den ganzen Zeitraum */
export function jahresTabelle(jahre: number[], a: Auswertung, zeilen: { name: string; werte: number[]; fett?: boolean }[], erste: string): TabellenDaten {
  const ab = Math.max(0, jahre.length - 5);
  return {
    spalten: [{ titel: erste }, ...jahre.slice(ab).map((j) => ({ titel: a.laufendesJahr && j === a.wahl.bis ? `${j} bis heute` : String(j) })), ...(jahre.length > 1 ? [{ titel: `Summe ${jahre[0]}–${jahre[jahre.length - 1]}` }] : [])],
    zeilen: zeilen.map((z) => ({ zellen: [z.name, ...z.werte.slice(ab).map(euroText), ...(jahre.length > 1 ? [euroText(z.werte.reduce((s, w) => s + w, 0))] : [])], fett: z.fett })),
  };
}

export type ThemaDarstellung = Omit<Darstellung, "titel">;
