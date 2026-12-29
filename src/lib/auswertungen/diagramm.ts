// Grafiken der Auswertungen (Paket „auswertungen“): rechnet aus Zahlenreihen einfache Formen (Rechtecke, Linien, Texte). Die Seite
// zeichnet sie als SVG, das PDF als Vektoren mit pdfkit – eine Rechnung, dieselben Werte. Reine Funktionen ohne Browser.
//
// Regeln:
// 1. Werte in Cent; die Achse beginnt immer bei 0 und reicht bei negativen Werten darunter. Schritte 1, 2, 2,5 oder 5 × 10^n Euro.
// 2. `gestapelt`: je Kategorie positive Werte nach oben, negative nach unten; darüber wahlweise eine Linie (z. B. Überschuss).
//    `linie`: eine Linie je Reihe; ein fehlender Wert (null) unterbricht sie und wird nie als 0 gezeichnet.
//    `quer`: waagerechte Balken einer Reihe mit Name darüber und Betrag daneben.
// 3. Reihen unterscheiden sich durch Farbe und Muster (`stil`); die Legende steht im Bild.

import { euroText, GESCHUETZT, MINUS } from "@/lib/geld";

export interface Reihe {
  name: string;
  werte: (number | null)[];
  /** 0 … 4: Farbe mit Muster, siehe `STILE` */
  stil: number;
}

export interface DiagrammAngaben {
  art: "gestapelt" | "linie" | "quer";
  kategorien: string[];
  reihen: Reihe[];
  /** nur `gestapelt` */
  linie?: { name: string; werte: (number | null)[] };
}

/** Muster je Stil: Die Farbe allein unterscheidet nie. */
export const STILE = ["voll", "schraeg", "hell", "gegen", "waagerecht"] as const;
export type Muster = (typeof STILE)[number];

export type LinienRolle = "gitter" | "null" | "wert" | "ueberlagerung";

export type Form =
  | { form: "rechteck"; x: number; y: number; b: number; h: number; stil: number; titel?: string }
  | { form: "linie"; punkte: [number, number][]; rolle: LinienRolle; stil: number; gestrichelt?: boolean }
  | { form: "punkt"; x: number; y: number; rolle: LinienRolle; stil: number; titel?: string }
  | { form: "text"; x: number; y: number; text: string; anker: "start" | "middle" | "end"; rolle: "achse" | "name" | "wert" };

export interface Zeichnung {
  breite: number;
  hoehe: number;
  schrift: number;
  formen: Form[];
}

/** „12.500 €“ für die Achse: ganze Euro */
export function achsText(cent: number): string {
  const ganz = String(Math.round(Math.abs(cent) / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${cent < 0 ? MINUS : ""}${ganz}${GESCHUETZT}€`;
}

/** Achsenwerte in Cent von unter dem kleinsten bis über den größten Wert, immer mit 0; höchstens `anzahl` + 2 Schritte */
export function achse(min: number, max: number, anzahl = 4): number[] {
  const unten = Math.min(0, min);
  const oben = Math.max(0, max);
  if (unten === oben) return [0, 10_000];
  const roh = (oben - unten) / 100 / anzahl;
  const potenz = 10 ** Math.floor(Math.log10(Math.max(roh, 1)));
  const schritt = Math.round([1, 2, 2.5, 5, 10].map((f) => f * potenz).find((s) => s >= roh && Number.isInteger(s * 100))! * 100);
  const werte: number[] = [];
  for (let v = Math.floor(unten / schritt); v <= Math.ceil(oben / schritt); v++) werte.push(v === 0 ? 0 : v * schritt);
  return werte;
}

/** geschätzte Textbreite (Inter, etwas großzügig) */
const textBreite = (text: string, schrift: number) => text.length * schrift * 0.58;

function kuerze(text: string, breite: number, schrift: number): string {
  const passt = Math.floor(breite / (schrift * 0.58));
  return text.length <= passt ? text : `${text.slice(0, Math.max(1, passt - 1)).trimEnd()}…`;
}

const titel = (reihe: string, kategorie: string, cent: number) => `${reihe}, ${kategorie}: ${euroText(cent)}`;

/** Legende am oberen Rand, umbrechend; liefert die Höhe */
function legende(formen: Form[], eintraege: { name: string; stil: number; linie: boolean; gestrichelt?: boolean; rolle: LinienRolle }[], breite: number, s: number): number {
  let x = 0;
  let y = 0;
  const zeile = s * 1.7;
  for (const e of eintraege) {
    const b = s * 2 + textBreite(e.name, s) + s;
    if (x > 0 && x + b > breite) {
      x = 0;
      y += zeile;
    }
    if (e.linie) formen.push({ form: "linie", punkte: [[x, y + s * 0.6], [x + s * 1.5, y + s * 0.6]], rolle: e.rolle, stil: e.stil, gestrichelt: e.gestrichelt });
    else formen.push({ form: "rechteck", x, y: y + s * 0.1, b: s, h: s, stil: e.stil });
    formen.push({ form: "text", x: x + s * (e.linie ? 1.9 : 1.4), y: y + s * 0.95, text: e.name, anker: "start", rolle: "name" });
    x += b;
  }
  return y + zeile + s * 0.5;
}

function quer(d: DiagrammAngaben, breite: number, s: number): Zeichnung {
  const formen: Form[] = [];
  const reihe = d.reihen[0];
  const werte = reihe.werte.map((w) => w ?? 0);
  const max = Math.max(0, ...werte);
  const min = Math.min(0, ...werte);
  const textPlatz = Math.max(...werte.map((w) => textBreite(euroText(w), s))) + s * 0.6;
  const links = min < 0 ? textPlatz : 0;
  const nutzbar = breite - textPlatz - links;
  const massstab = max - min > 0 ? nutzbar / (max - min) : 0;
  const x0 = links + -min * massstab;
  const balken = s * 1.1;
  const zeile = s * 1.45 + balken + s * 0.9;
  d.kategorien.forEach((k, i) => {
    const w = werte[i];
    const y = i * zeile;
    formen.push({ form: "text", x: 0, y: y + s, text: kuerze(k, breite, s), anker: "start", rolle: "name" });
    const b = Math.abs(w) * massstab;
    const x = w < 0 ? x0 - b : x0;
    if (b > 0) formen.push({ form: "rechteck", x, y: y + s * 1.45, b: Math.max(b, 1), h: balken, stil: w < 0 ? 1 : reihe.stil, titel: titel(reihe.name, k, w) });
    // Nulllinie nur neben dem Balken, damit sie nicht durch die Namen läuft
    if (min < 0) formen.push({ form: "linie", punkte: [[x0, y + s * 1.25], [x0, y + s * 1.65 + balken]], rolle: "null", stil: 0 });
    formen.push({ form: "text", x: w < 0 ? x - s * 0.4 : x0 + b + s * 0.4, y: y + s * 1.45 + balken * 0.5 + s * 0.36, text: euroText(w), anker: w < 0 ? "end" : "start", rolle: "wert" });
  });
  const hoehe = d.kategorien.length * zeile;
  return { breite, hoehe, schrift: s, formen };
}

export function zeichne(d: DiagrammAngaben, o: { breite: number; schrift: number; hoehe?: number }): Zeichnung {
  const { breite, schrift: s } = o;
  if (d.art === "quer") return quer(d, breite, s);
  const formen: Form[] = [];
  const n = d.kategorien.length;
  const stapel = d.kategorien.map((_, i) => {
    const werte = d.reihen.map((r) => r.werte[i] ?? 0);
    return { oben: werte.reduce((a, w) => a + Math.max(0, w), 0), unten: werte.reduce((a, w) => a + Math.min(0, w), 0) };
  });
  const linienWerte = (d.art === "linie" ? d.reihen.flatMap((r) => r.werte) : (d.linie?.werte ?? [])).filter((w): w is number => w !== null);
  const alle = [...linienWerte, ...(d.art === "gestapelt" ? stapel.flatMap((x) => [x.oben, x.unten]) : [])];
  const stufen = achse(Math.min(0, ...alle), Math.max(0, ...alle));

  const oben =
    legende(
      formen,
      [
        ...d.reihen.map((r) => ({ name: r.name, stil: r.stil, linie: d.art === "linie", gestrichelt: d.art === "linie" && STILE[r.stil] !== "voll", rolle: "wert" as const })),
        ...(d.linie ? [{ name: d.linie.name, stil: 0, linie: true, rolle: "ueberlagerung" as const }] : []),
      ],
      breite,
      s,
    ) + s * 0.4;
  const flaeche = o.hoehe ?? Math.min(breite * 0.55, s * 20);
  const links = Math.max(...stufen.map((v) => textBreite(achsText(v), s))) + s * 0.4;
  const unten = oben + flaeche;
  const min = stufen[0];
  const max = stufen[stufen.length - 1];
  const y = (cent: number) => oben + ((max - cent) / (max - min)) * flaeche;
  const feld = (breite - links) / n;
  const mitte = (i: number) => links + feld * (i + 0.5);

  for (const v of stufen) {
    formen.push({ form: "linie", punkte: [[links, y(v)], [breite, y(v)]], rolle: v === 0 ? "null" : "gitter", stil: 0 });
    formen.push({ form: "text", x: links - s * 0.4, y: y(v) + s * 0.35, text: achsText(v), anker: "end", rolle: "achse" });
  }
  // Beschriftung der Kategorien: jede, solange sie passt, sonst jede zweite, dritte …
  const jede = Math.max(1, Math.ceil((Math.max(...d.kategorien.map((k) => textBreite(k, s))) + s * 0.8) / feld));
  d.kategorien.forEach((k, i) => {
    if (i % jede === 0) formen.push({ form: "text", x: mitte(i), y: unten + s * 1.4, text: k, anker: "middle", rolle: "achse" });
  });

  if (d.art === "gestapelt") {
    const b = Math.min(feld * 0.64, s * 4.5);
    d.kategorien.forEach((k, i) => {
      let hoch = 0;
      let tief = 0;
      for (const r of d.reihen) {
        const w = r.werte[i] ?? 0;
        if (w === 0) continue;
        const ab = w > 0 ? hoch : tief;
        if (w > 0) hoch += w;
        else tief += w;
        const yo = y(Math.max(ab, ab + w));
        formen.push({ form: "rechteck", x: mitte(i) - b / 2, y: yo, b, h: Math.max(0.5, y(Math.min(ab, ab + w)) - yo), stil: r.stil, titel: titel(r.name, k, w) });
      }
    });
  }
  const linien = d.art === "linie" ? d.reihen.map((r) => ({ ...r, rolle: "wert" as const })) : d.linie ? [{ ...d.linie, stil: 0, rolle: "ueberlagerung" as const }] : [];
  for (const l of linien) {
    const gestrichelt = l.rolle === "wert" && STILE[l.stil] !== "voll";
    let punkte: [number, number][] = [];
    const schliesse = () => {
      if (punkte.length > 1) formen.push({ form: "linie", punkte, rolle: l.rolle, stil: l.stil, gestrichelt });
      punkte = [];
    };
    l.werte.forEach((w, i) => {
      if (w === null) schliesse();
      else punkte.push([mitte(i), y(w)]);
    });
    schliesse();
    l.werte.forEach((w, i) => {
      if (w !== null) formen.push({ form: "punkt", x: mitte(i), y: y(w), rolle: l.rolle, stil: l.stil, titel: titel(l.name, d.kategorien[i], w) });
    });
  }
  return { breite, hoehe: unten + s * 2, schrift: s, formen };
}
