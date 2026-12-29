// Zwei Kontakte zusammenführen (Paket „kleinkram“): welche Angaben der bleibende Kontakt behält, welche er übernimmt und welche
// entfallen. Reine Funktion; Vorschau und Dienst (kontakt-zusammenfuehren.ts) rechnen damit dasselbe.
//
// Regeln (Entscheidung des Eigentümers):
// 1. Leere Felder des bleibenden Kontakts füllt der andere.
// 2. Bei Abweichungen gewinnt der bleibende; der andere Wert entfällt und steht in der Vorschau.
// 3. Rolle und „bevorzugt“ sind nie leer, dort gilt immer der bleibende. Gewerke übernimmt nur eine Rolle, die welche hat.
// 4. Dieselbe Telefonnummer in anderer Schreibweise und dieselbe E-Mail in anderer Groß-/Kleinschreibung sind keine Abweichung.

import { KONTAKT_ROLLE_BEZEICHNUNG, type KontaktRolle } from "@/lib/kontakt-rolle";
import { gewerkeText, hatGewerke, type Gewerk } from "./gewerk";
import { telefonSchluessel } from "./telefon";

export interface KontaktAngaben {
  rolle: KontaktRolle;
  name: string;
  firma: string | null;
  bezeichnung: string | null;
  email: string | null;
  telefon: string | null;
  mobil: string | null;
  anschrift: string | null;
  notiz: string | null;
  gewerke: Gewerk[];
  bevorzugt: boolean;
}

const TEXTFELDER = [
  ["name", "Name"],
  ["firma", "Firma"],
  ["bezeichnung", "Bezeichnung"],
  ["email", "E-Mail"],
  ["telefon", "Telefon"],
  ["mobil", "Mobil"],
  ["anschrift", "Anschrift"],
  ["notiz", "Notiz"],
] as const;
type Textfeld = (typeof TEXTFELDER)[number][0];

export interface FeldVergleich {
  feld: keyof KontaktAngaben;
  titel: string;
  /** Wert danach; null = leer */
  danach: string | null;
  /** aus dem anderen Kontakt übernommen */
  uebernommen: boolean;
  /** abweichender Wert des anderen Kontakts, der wegfällt */
  entfaellt: string | null;
}

export interface Zusammenfuehrung {
  felder: FeldVergleich[];
  /** nur die Felder, die sich am bleibenden Kontakt ändern */
  daten: Partial<Record<Textfeld, string>> & { gewerke?: Gewerk[] };
}

const wert = (w: string | null) => w?.trim() || null;

function gleich(feld: Textfeld, a: string, b: string): boolean {
  if (feld === "telefon" || feld === "mobil") {
    const [x, y] = [telefonSchluessel(a), telefonSchluessel(b)];
    if (x && y) return x === y;
  }
  return feld === "email" ? a.toLowerCase() === b.toLowerCase() : a === b;
}

export function planeZusammenfuehrung(bleibt: KontaktAngaben, weg: KontaktAngaben): Zusammenfuehrung {
  const daten: Zusammenfuehrung["daten"] = {};
  const rolle = (r: KontaktRolle) => KONTAKT_ROLLE_BEZEICHNUNG[r];
  const felder: FeldVergleich[] = [{ feld: "rolle", titel: "Rolle", danach: rolle(bleibt.rolle), uebernommen: false, entfaellt: weg.rolle === bleibt.rolle ? null : rolle(weg.rolle) }];
  for (const [feld, titel] of TEXTFELDER) {
    const [b, w] = [wert(bleibt[feld]), wert(weg[feld])];
    const uebernommen = b === null && w !== null;
    if (uebernommen) daten[feld] = w;
    felder.push({ feld, titel, danach: b ?? w, uebernommen, entfaellt: b !== null && w !== null && !gleich(feld, b, w) ? w : null });
  }
  const [gb, gw] = [bleibt.gewerke, weg.gewerke];
  if (gb.length > 0 || gw.length > 0) {
    const uebernommen = gb.length === 0 && hatGewerke(bleibt.rolle);
    if (uebernommen) daten.gewerke = [...gw];
    const danach = uebernommen ? gw : gb;
    felder.push({ feld: "gewerke", titel: "Gewerke", danach: danach.length > 0 ? gewerkeText(danach) : null, uebernommen, entfaellt: gw.some((g) => !danach.includes(g)) ? gewerkeText(gw) : null });
  }
  if (bleibt.bevorzugt !== weg.bevorzugt) felder.push({ feld: "bevorzugt", titel: "Bevorzugt", danach: bleibt.bevorzugt ? "ja" : "nein", uebernommen: false, entfaellt: weg.bevorzugt ? "ja" : "nein" });
  return { felder, daten };
}
