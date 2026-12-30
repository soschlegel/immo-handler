// Bausteine der Darstellung einer Auswertung (Paket „auswertungen“): Typen, Texte und gemeinsame Tabellen. Reine Funktionen.

import { einheitReiterHref } from "@/lib/einheit-reiter";
import { feldAnker } from "@/lib/formular/adresse";
import { formatiereBp } from "@/lib/prozent";
import { euroText } from "@/lib/geld";
import type { DiagrammAngaben } from "./diagramm";
import type { Auswertung, Kennzahl, KennzahlUmfang, Weggelassen } from "./typen";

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
  /** „über 5 von 7 Einheiten“; die übrigen nennt der Baustein „umfang“ */
  umfang?: string;
}

/** Was in Kennzahlen nicht enthalten ist, je Grund mit Verweis zum Eintragen (Paket „feinschliff“) */
export interface UmfangEintrag {
  /** „Brutto- und Nettomietrendite 2025“ */
  kennzahl: string;
  /** „über 5 von 7 Einheiten“ bzw. „außerdem“ */
  ueber: string;
  ohne: { grund: string; orte: { text: string; eintragen: string | null; ansehen: string | null }[] }[];
}

export type Baustein =
  | { art: "kennzahlen"; eintraege: KennzahlKarte[] }
  | { art: "umfang"; titel: string; eintraege: UmfangEintrag[] }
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

const ueberText = (u: KennzahlUmfang) => `über ${u.ueber} von ${u.von} ${u.von === 1 ? "Einheit" : "Einheiten"}`;
/** In Tabellen: „3,00 % (5 von 7)“, wenn Einheiten fehlen */
export const mitUmfangText = (k: Kennzahl, text: (k: Kennzahl) => string) => (k.umfang && k.umfang.ueber < k.umfang.von ? `${text(k)} (${k.umfang.ueber} von ${k.umfang.von})` : text(k));
export const UMFANG_ERKLAERUNG = "„(5 von 7)“: nur über die Einheiten, für die alle Angaben da sind.";

/** Felder der Formularseite der Einheit je Grund */
const FELD_ZU: Readonly<Record<string, string>> = { Kaufpreis: "kaufpreis", Kaufdatum: "kaufdatum", "Kaufdatum oder Mietverhältnis": "kaufdatum", Wohnfläche: "wohnflaecheQm" };

/** Wo sich eintragen lässt, was fehlt: Formularseite der Einheit, Reiter Geld (Buchungen, Darlehen) oder Vermietung (Miete am Mietverhältnis) */
function eintragenHref(w: Weggelassen): string | null {
  if (!w.wohnungId) return null;
  if (Object.hasOwn(FELD_ZU, w.grund)) return `/wohnungen/${w.wohnungId}/bearbeiten#${feldAnker(FELD_ZU[w.grund])}`;
  if (w.grund === "Kaltmiete") return einheitReiterHref(w.wohnungId, "vermietung");
  return w.grund.startsWith("Mietbuchungen") || w.grund === "bekannte Restschuld" ? einheitReiterHref(w.wohnungId, "geld") : null;
}

function nachGrund(liste: readonly Weggelassen[]): UmfangEintrag["ohne"] {
  const gruende = new Map<string, UmfangEintrag["ohne"][number]>();
  for (const w of liste) {
    const g = gruende.get(w.grund) ?? { grund: w.grund, orte: [] };
    g.orte.push({ text: w.ort, eintragen: eintragenHref(w), ansehen: w.wohnungId ? `/wohnungen/${w.wohnungId}` : null });
    gruende.set(w.grund, g);
  }
  return [...gruende.values()];
}

/**
 * Baustein „Nicht alles enthalten“. Fehlen einer Kennzahl dieselben Einheiten wie einer davor, steht sie bei ihr; was ihr darüber hinaus fehlt
 * (Buchungen am Objekt), folgt als eigener Eintrag mit „außerdem“.
 */
export function umfangBaustein(kennzahlen: readonly { titel: string; k: Kennzahl }[]): Baustein[] {
  const gleich = (a: Weggelassen, b: Weggelassen) => a.grund === b.grund && a.ort === b.ort && a.wohnungId === b.wohnungId;
  const eintraege: { roh: KennzahlUmfang; e: UmfangEintrag }[] = [];
  const dazu: UmfangEintrag[] = [];
  for (const { titel, k } of kennzahlen) {
    const u = k.umfang;
    if (!u) continue;
    const schon = eintraege.find((x) => x.roh.ueber === u.ueber && x.roh.von === u.von && x.roh.ohne.every((a) => u.ohne.some((b) => gleich(a, b))));
    if (!schon) {
      eintraege.push({ roh: u, e: { kennzahl: titel, ueber: ueberText(u), ohne: nachGrund(u.ohne) } });
      continue;
    }
    schon.e.kennzahl += ` und ${titel}`;
    const mehr = u.ohne.filter((b) => !schon.roh.ohne.some((a) => gleich(a, b)));
    if (mehr.length > 0) dazu.push({ kennzahl: titel, ueber: "außerdem", ohne: nachGrund(mehr) });
  }
  return eintraege.length > 0 ? [{ art: "umfang", titel: "Nicht alles enthalten", eintraege: [...eintraege.map((x) => x.e), ...dazu] }] : [];
}

/** „Bruttomietrendite 2025: über 5 von 7 Einheiten; ohne Kaufpreis: A, B“ (PDF) */
export const umfangSatz = (e: UmfangEintrag) => `${e.kennzahl}: ${[e.ueber, ...e.ohne.map((g) => `ohne ${g.grund}: ${g.orte.map((o) => o.text).join(", ")}`)].join("; ").replace("außerdem; ", "außerdem ")}`;
export const jahrName = (jahr: number, a: Auswertung) => (a.laufendesJahr && jahr === a.wahl.bis ? `${jahr} (bis heute)` : String(jahr));

export function karte(titel: string, k: Kennzahl, text: (k: Kennzahl) => string, zusatz?: string): KennzahlKarte {
  return k.wert === null ? { titel, wert: STRICH, fehlt: k.fehlt, zusatz } : { titel, wert: text(k), zusatz, umfang: k.umfang && ueberText(k.umfang) };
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
