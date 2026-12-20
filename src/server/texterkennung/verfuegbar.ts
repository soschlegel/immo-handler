// Ist die Texterkennung auf diesem Rechner nutzbar? Eingeschaltet (OCR_ENABLED), tesseract mit deutschen
// Sprachdaten und pdftoppm/pdfinfo (poppler-utils) vorhanden; tiffcp (tiff-tools) ist optional. Unter Windows in der Entwicklung, in Tests und in
// älteren Images fehlen die Programme – dann heißt es „nicht verfügbar“, und nichts anderes ändert sich.
// Das Ergebnis wird je Prozess gemerkt (die Programme kommen zur Laufzeit nicht hinzu).

import { aufrufer } from "./aufrufer";
import { ocrEinstellungen } from "./einstellungen";

export type Verfuegbarkeit =
  | { verfuegbar: true; version: string; osd: boolean; nice: boolean; tiffcp: boolean }
  | { verfuegbar: false; grund: "ausgeschaltet" | "fehlt" | "sprache"; meldung: string };

export const MELDUNG_AUSGESCHALTET = "Die Texterkennung ist ausgeschaltet (OCR_ENABLED=false).";
export const MELDUNG_FEHLT = "Die Texterkennung ist auf diesem Server nicht installiert (tesseract und poppler-utils fehlen).";
export const MELDUNG_SPRACHE = "Die Texterkennung hat keine deutschen Sprachdaten (tesseract-ocr-data-deu fehlt).";

const PRUEF_MS = 10_000;

let gemerkt: Promise<Verfuegbarkeit> | null = null;

async function pruefe(): Promise<Verfuegbarkeit> {
  if (!ocrEinstellungen().eingeschaltet) return { verfuegbar: false, grund: "ausgeschaltet", meldung: MELDUNG_AUSGESCHALTET };
  const lauf = aufrufer();
  const version = await lauf("tesseract", ["--version"], { zeitlimitMs: PRUEF_MS });
  if (version.code !== 0) return { verfuegbar: false, grund: "fehlt", meldung: MELDUNG_FEHLT };
  for (const programm of ["pdftoppm", "pdfinfo"]) {
    const p = await lauf(programm, ["-v"], { zeitlimitMs: PRUEF_MS });
    if (p.fehlt || p.code === null) return { verfuegbar: false, grund: "fehlt", meldung: MELDUNG_FEHLT };
  }
  const sprachen = await lauf("tesseract", ["--list-langs"], { zeitlimitMs: PRUEF_MS });
  const liste = `${sprachen.stdout}\n${sprachen.stderr}`.split(/\r?\n/).map((z) => z.trim());
  if (!liste.includes("deu")) return { verfuegbar: false, grund: "sprache", meldung: MELDUNG_SPRACHE };
  const nice = await lauf("nice", ["-n", "19", "tesseract", "--version"], { zeitlimitMs: PRUEF_MS });
  // tiffcp (tiff-tools) trennt mehrseitige TIFF in Seiten; ohne liest tesseract die Datei als Ganzes (siehe erkennen.ts).
  const tiffcp = await lauf("tiffcp", [], { zeitlimitMs: PRUEF_MS });
  const erste = `${version.stdout}\n${version.stderr}`.split(/\r?\n/).find((z) => z.trim()) ?? "tesseract";
  return { verfuegbar: true, version: erste.trim().slice(0, 100), osd: liste.includes("osd"), nice: nice.code === 0, tiffcp: !tiffcp.fehlt && tiffcp.code !== null };
}

/** Verfügbarkeit (je Prozess einmal geprüft). */
export function texterkennungVerfuegbar(): Promise<Verfuegbarkeit> {
  gemerkt ??= pruefe().catch(() => ({ verfuegbar: false, grund: "fehlt", meldung: MELDUNG_FEHLT }) as const);
  return gemerkt;
}

/** Nur für Tests: gemerktes Ergebnis vergessen (z. B. nach `setzeAufrufer`). */
export function vergissVerfuegbarkeit(): void {
  gemerkt = null;
}
