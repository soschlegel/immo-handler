// Eingabe und Anzeige für den Kaufrechner (deutsche Formate, ohne Intl, damit Server und Browser gleich ausgeben).
// Prozent mit zwei Nachkommastellen, Geld wie `formatiereEuro` (ganze Cent), Kaufpreisfaktor mit einer Nachkommastelle.

import { euro } from "./rechnen";
import type { LaufzeitStatus } from "./typen";

/** „3,57“, „3.57 %“, „0“ → Basispunkte (0 … `max`); null bei ungültiger Eingabe. */
export function leseProzentBp(text: string, max = 10_000): number | null {
  const t = text.trim().replace(/\s|%/g, "").replace(",", ".");
  const m = /^(\d{1,3})(?:\.(\d{0,2}))?$/.exec(t);
  if (!m) return null;
  const bp = Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0") || "0");
  return bp <= max ? bp : null;
}

/** Basispunkte als Eingabewert „3,57“. */
export function bpZuEingabe(bp: number): string {
  return (bp / 100).toFixed(2).replace(".", ",");
}

/** Basispunkte als „3,57 %“ (immer zwei Nachkommastellen); „–“ bei null. */
export function formatiereProzent(bp: number | null | undefined): string {
  if (bp === null || bp === undefined) return "–";
  const negativ = bp < 0;
  const betrag = Math.abs(bp);
  const ganz = String(Math.floor(betrag / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${negativ ? "−" : ""}${ganz},${String(betrag % 100).padStart(2, "0")} %`;
}

/** Cent als „1.234,56 €“ (auch negativ mit echtem Minus); „–“ bei null. */
export function formatiereCent(cent: number | null | undefined): string {
  return cent === null || cent === undefined ? "–" : euro(cent);
}

/** Kaufpreisfaktor aus Hundertsteln: „22,5-fach“; „–“ bei null. */
export function formatiereFaktor(hundertstel: number | null | undefined): string {
  if (hundertstel === null || hundertstel === undefined) return "–";
  const zehntel = Math.round(hundertstel / 10);
  return `${Math.floor(zehntel / 10)},${zehntel % 10}-fach`;
}

/** „JJJJ-MM“ → „MM/JJJJ“. */
export function formatiereMonat(jjjjmm: string | null | undefined): string {
  return jjjjmm ? `${jjjjmm.slice(5, 7)}/${jjjjmm.slice(0, 4)}` : "–";
}

/** Monate als „27 Jahre 4 Monate“. */
export function formatiereDauer(monate: number): string {
  const j = Math.floor(monate / 12);
  const m = monate % 12;
  const teile = [j > 0 ? `${j} ${j === 1 ? "Jahr" : "Jahre"}` : "", m > 0 ? `${m} ${m === 1 ? "Monat" : "Monate"}` : ""].filter(Boolean);
  return teile.length ? teile.join(" ") : "0 Monate";
}

/** Laufzeit bis schuldenfrei als Text. */
export function formatiereLaufzeit(l: { status: LaufzeitStatus; monate: number | null; ende: string | null }): string {
  if (l.status === "nie") return "wird nie getilgt";
  if (l.status === "zu-lang") return "über 100 Jahre";
  return `${formatiereDauer(l.monate ?? 0)} (bis ${formatiereMonat(l.ende)})`;
}
