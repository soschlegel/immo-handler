// Einstellungen der Texterkennung aus der Umgebung (docs/betrieb/variablen.md). Unsinnige Werte fallen auf den
// Standard zurück und werden auf vernünftige Grenzen gekürzt.

export interface OcrEinstellungen {
  /** OCR_ENABLED (Standard true): aus = keine Texterkennung, auch wenn die Programme vorhanden sind. */
  eingeschaltet: boolean;
  /** OCR_MAX_PAGES (Standard 20, 1–500): nur die ersten N Seiten eines PDFs. */
  maxSeiten: number;
  /** OCR_MAX_MB (Standard 25, 1–200): größere Dateien werden nicht erkannt. */
  maxBytes: number;
  /** OCR_TIMEOUT_SECONDS (Standard 120, 10–540): Zeitlimit je Programmaufruf (eine Seite). */
  zeitlimitMs: number;
  /** Zeitlimit des ganzen Laufs: 8 Minuten, unter der Sperrdauer eines Jobs (10 Minuten), damit kein zweiter Worker übernimmt. */
  gesamtMs: number;
}

export const GESAMT_MS = 8 * 60 * 1000;

function zahl(wert: string | undefined, standard: number, min: number, max: number): number {
  const n = Number((wert ?? "").trim());
  if (!(wert ?? "").trim() || !Number.isFinite(n)) return standard;
  return Math.min(max, Math.max(min, Math.floor(n)));
}

function schalter(wert: string | undefined, standard: boolean): boolean {
  const w = (wert ?? "").trim().toLowerCase();
  if (["false", "0", "nein", "aus", "off", "no"].includes(w)) return false;
  if (["true", "1", "ja", "an", "on", "yes"].includes(w)) return true;
  return standard;
}

export function ocrEinstellungen(env: Record<string, string | undefined> = process.env): OcrEinstellungen {
  return {
    eingeschaltet: schalter(env.OCR_ENABLED, true),
    maxSeiten: zahl(env.OCR_MAX_PAGES, 20, 1, 500),
    maxBytes: zahl(env.OCR_MAX_MB, 25, 1, 200) * 1024 * 1024,
    zeitlimitMs: zahl(env.OCR_TIMEOUT_SECONDS, 120, 10, 540) * 1000,
    gesamtMs: GESAMT_MS,
  };
}
