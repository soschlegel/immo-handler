// Texterkennung einer Datei: PDFs Seite für Seite mit pdftoppm in ein Graustufenbild (PGM) (längste Kante 3508 px,
// entspricht A4 mit 300 dpi) und tesseract (deu) auf jede Seite; Bilder direkt mit tesseract. TIFF (vom Scanner, auch
// mehrseitig, LZW/CCITT G4/JPEG – im Alpine-Image geprüft) liest tesseract selbst; mehrseitige trennt tiffcp in
// einzelne Seiten, damit Seitenlimit und Zeitlimit je Seite wie bei PDFs gelten. Nur der Text wird
// gebraucht – die Originaldatei bleibt unverändert. Arbeitsordner im Temp-Verzeichnis, der immer aufgeräumt wird;
// immer nur ein Lauf je Prozess; niedrige Priorität über `nice`, wenn vorhanden.

import { mkdtemp, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { BILD_KANTE_MINDESTENS, BILD_PIXEL_HOECHSTENS, kuerzeMeldung } from "@/lib/texterkennung";
import { aufrufer, type AufrufErgebnis } from "./aufrufer";
import { bildMasse, tiffSeiten, type Masse } from "@/server/bildmasse";
import { ocrEinstellungen, type OcrEinstellungen } from "./einstellungen";
import { texterkennungVerfuegbar } from "./verfuegbar";

/** Präfix der Arbeitsordner (alte Reste nach einem Absturz räumt der nächste Lauf weg). */
export const ORDNER_PRAEFIX = "immo-ocr-";

/** Längste Kante der Seitenbilder in Pixeln (A4 mit 300 dpi); begrenzt den Speicher auch bei riesigen Seiten. */
const SEITE_KANTE = 3508;

export interface OcrErgebnis {
  text: string;
  /** verarbeitete Seiten */
  seiten: number;
  /** Seiten des Dokuments (Bild: 1) */
  seitenGesamt: number;
  /** warum weniger Seiten verarbeitet wurden */
  abgebrochen: "seitenlimit" | "zeitlimit" | null;
}

/** Fehler der Texterkennung. `endgueltig`: Wiederholen bringt nichts (zu groß, unlesbar, Zeitlimit). */
export class OcrFehler extends Error {
  constructor(
    message: string,
    readonly endgueltig: boolean,
  ) {
    super(message);
    this.name = "OcrFehler";
  }
}

/** Texterkennung auf diesem Rechner nicht verfügbar (Programm fehlt oder ausgeschaltet). */
export class OcrNichtVerfuegbarFehler extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OcrNichtVerfuegbarFehler";
  }
}

let kette: Promise<unknown> = Promise.resolve();

/** Immer nur ein Lauf gleichzeitig je Prozess (der Worker bearbeitet Jobs ohnehin nacheinander). */
function nacheinander<T>(f: () => Promise<T>): Promise<T> {
  const lauf = kette.then(f, f);
  kette = lauf.catch(() => undefined);
  return lauf;
}

let aufgeraeumt = false;

/**
 * Reste früherer Läufe (Worker während eines Laufs beendet) einmal je Prozess entfernen – nur Ordner, die älter als
 * eine Stunde sind, damit ein anderer Prozess mit demselben Temp-Ordner nicht gestört wird.
 */
async function raeumeAlteOrdnerAuf(basis: string): Promise<void> {
  if (aufgeraeumt) return;
  aufgeraeumt = true;
  try {
    const grenze = Date.now() - 60 * 60 * 1000;
    for (const name of await readdir(basis)) {
      if (!name.startsWith(ORDNER_PRAEFIX)) continue;
      const s = await stat(join(basis, name)).catch(() => null);
      if (s && s.mtimeMs < grenze) await rm(join(basis, name), { recursive: true, force: true });
    }
  } catch {
    // Temp-Ordner nicht lesbar: nichts aufzuräumen
  }
}

function fehlerText(e: AufrufErgebnis): string {
  return kuerzeMeldung(e.stderr || e.stdout || `Exit-Code ${e.code ?? "unbekannt"}`, 300);
}

function textAus(stdout: string): string {
  return stdout.replace(/\f/g, "\n").replace(/[ \t]+\n/g, "\n").trim();
}

interface Lauf {
  ordner: string;
  e: OcrEinstellungen;
  nice: boolean;
  osd: boolean;
  tiffcp: boolean;
  ende: number;
}

async function rufe(l: Lauf, programm: string, argumente: string[]): Promise<AufrufErgebnis> {
  const zeitlimitMs = Math.max(1000, Math.min(l.e.zeitlimitMs, l.ende - Date.now()));
  const [p, a] = l.nice ? ["nice", ["-n", "19", programm, ...argumente]] : [programm, argumente];
  const r = await aufrufer()(p, a, { zeitlimitMs, cwd: l.ordner });
  if (r.zeitlimit) throw new OcrFehler(`Zeitlimit überschritten (${programm}, ${Math.round(zeitlimitMs / 1000)} s).`, true);
  if (r.fehlt) throw new OcrNichtVerfuegbarFehler(`Programm ${programm} nicht gefunden.`);
  return r;
}

async function tesseract(l: Lauf, bild: string): Promise<string> {
  // --psm 1: Seitenaufteilung mit Lage-Erkennung (gedrehte Scans, Handyfotos ohne EXIF-Drehung); ohne osd-Daten 3.
  const r = await rufe(l, "tesseract", [bild, "stdout", "-l", "deu", "--psm", l.osd ? "1" : "3"]);
  if (r.code !== 0) throw new OcrFehler(`Tesseract ist gescheitert: ${fehlerText(r)}`, false);
  return textAus(r.stdout);
}

async function pdfSeiten(l: Lauf, datei: string): Promise<number> {
  const r = await rufe(l, "pdfinfo", [datei]);
  const treffer = /^Pages:\s+(\d+)/m.exec(r.stdout);
  if (r.code !== 0 || !treffer) throw new OcrFehler(`Das PDF ist nicht lesbar (${fehlerText(r)}).`, true);
  return Number(treffer[1]);
}

async function erkennePdf(l: Lauf, datei: string): Promise<OcrErgebnis> {
  const seitenGesamt = await pdfSeiten(l, datei);
  if (seitenGesamt < 1) throw new OcrFehler("Das PDF hat keine Seiten.", true);
  const anzahl = Math.min(seitenGesamt, l.e.maxSeiten);
  const teile: string[] = [];
  let abgebrochen: OcrErgebnis["abgebrochen"] = anzahl < seitenGesamt ? "seitenlimit" : null;
  for (let seite = 1; seite <= anzahl; seite++) {
    // Ist die Zeit des Laufs um, bleibt es bei den schon erkannten Seiten (mindestens eine).
    if (seite > 1 && Date.now() >= l.ende) {
      abgebrochen = "zeitlimit";
      break;
    }
    const basis = join(l.ordner, "seite");
    const nr = String(seite);
    // Graustufen als PGM (unkomprimiert): PNG zu schreiben kostete im Test zehnmal so lange wie die Erkennung selbst.
    const r = await rufe(l, "pdftoppm", ["-f", nr, "-l", nr, "-singlefile", "-gray", "-scale-to", String(SEITE_KANTE), datei, basis]);
    if (r.code !== 0) throw new OcrFehler(`Seite ${seite} ließ sich nicht in ein Bild umwandeln (${fehlerText(r)}).`, true);
    try {
      teile.push(await tesseract(l, `${basis}.pgm`));
    } finally {
      await rm(`${basis}.pgm`, { force: true });
    }
  }
  return { text: teile.filter(Boolean).join("\n\n"), seiten: teile.length, seitenGesamt, abgebrochen };
}

/** Schutz vor Pixelbomben und Symbolen: höchstens BILD_PIXEL_HOECHSTENS, mindestens BILD_KANTE_MINDESTENS Kante. */
function pruefeMasse(m: Masse, seite?: number): void {
  const wo = seite ? `Seite ${seite} ist` : "Das Bild ist";
  if (m.breite * m.hoehe > BILD_PIXEL_HOECHSTENS) {
    throw new OcrFehler(`${wo} zu groß für die Texterkennung (${m.breite} × ${m.hoehe} Pixel).`, true);
  }
  if (Math.max(m.breite, m.hoehe) < BILD_KANTE_MINDESTENS) {
    throw new OcrFehler(`${wo} zu klein für die Texterkennung (${m.breite} × ${m.hoehe} Pixel).`, true);
  }
}

async function erkenneBild(l: Lauf, inhalt: Buffer, mimeTyp: string): Promise<OcrErgebnis> {
  const m = bildMasse(inhalt, mimeTyp);
  if (!m) throw new OcrFehler("Die Bildgröße ist nicht lesbar.", true);
  pruefeMasse(m);
  const endung = mimeTyp === "image/png" ? "png" : mimeTyp === "image/webp" ? "webp" : "jpg";
  const datei = join(l.ordner, `bild.${endung}`);
  await writeFile(datei, inhalt);
  return { text: await tesseract(l, datei), seiten: 1, seitenGesamt: 1, abgebrochen: null };
}

/**
 * TIFF: Maße aller Seiten aus dem Dateikopf (Pixelbomben auf jeder verarbeiteten Seite abgewiesen), nur die ersten
 * `maxSeiten` Seiten. Eine Seite liest tesseract direkt; bei mehreren holt tiffcp jede Seite einzeln heraus (ohne
 * Neukodierung). Ohne tiffcp (ältere Images) liest tesseract die ganze Datei auf einmal – dann nur bis `maxSeiten`.
 */
async function erkenneTiff(l: Lauf, inhalt: Buffer): Promise<OcrErgebnis> {
  const seiten = tiffSeiten(inhalt);
  if (!seiten) throw new OcrFehler("Die TIFF-Datei ist nicht lesbar (Seiten oder Bildgröße fehlen).", true);
  const seitenGesamt = seiten.length;
  const anzahl = Math.min(seitenGesamt, l.e.maxSeiten);
  for (let i = 0; i < anzahl; i++) pruefeMasse(seiten[i], seitenGesamt > 1 ? i + 1 : undefined);
  const datei = join(l.ordner, "eingabe.tif");
  await writeFile(datei, inhalt);
  if (seitenGesamt === 1 || !l.tiffcp) {
    if (seitenGesamt > l.e.maxSeiten) {
      throw new OcrFehler(`Mehrseitige TIFF über ${l.e.maxSeiten} Seiten brauchen tiffcp (tiff-tools) auf dem Server.`, true);
    }
    return { text: await tesseract(l, datei), seiten: seitenGesamt, seitenGesamt, abgebrochen: null };
  }
  const teile: string[] = [];
  let abgebrochen: OcrErgebnis["abgebrochen"] = anzahl < seitenGesamt ? "seitenlimit" : null;
  for (let seite = 1; seite <= anzahl; seite++) {
    if (seite > 1 && Date.now() >= l.ende) {
      abgebrochen = "zeitlimit";
      break;
    }
    const ziel = join(l.ordner, "seite.tif");
    // Verzeichnisnummer ab 0 hinter dem Dateinamen: genau diese Seite, Kompression bleibt.
    const r = await rufe(l, "tiffcp", [`${datei},${seite - 1}`, ziel]);
    if (r.code !== 0) throw new OcrFehler(`Seite ${seite} ließ sich nicht aus der TIFF-Datei lösen (${fehlerText(r)}).`, true);
    try {
      teile.push(await tesseract(l, ziel));
    } finally {
      await rm(ziel, { force: true });
    }
  }
  return { text: teile.filter(Boolean).join("\n\n"), seiten: teile.length, seitenGesamt, abgebrochen };
}

/**
 * Erkennt den Text einer Datei (PDF, JPEG, PNG, WebP, TIFF). Wirft `OcrNichtVerfuegbarFehler`, wenn die Programme fehlen
 * oder die Texterkennung ausgeschaltet ist, `OcrFehler` bei Problemen mit der Datei oder dem Lauf.
 */
export async function erkenneText(inhalt: Buffer, mimeTyp: string, e: OcrEinstellungen = ocrEinstellungen()): Promise<OcrErgebnis> {
  const v = await texterkennungVerfuegbar();
  if (!v.verfuegbar) throw new OcrNichtVerfuegbarFehler(v.meldung);
  if (inhalt.length > e.maxBytes) {
    const mb = (n: number) => Math.round((n / 1024 / 1024) * 10) / 10;
    throw new OcrFehler(`Die Datei ist zu groß für die Texterkennung (${mb(inhalt.length)} MB, höchstens ${mb(e.maxBytes)} MB).`, true);
  }
  return nacheinander(async () => {
    const basis = tmpdir();
    await raeumeAlteOrdnerAuf(basis);
    const ordner = await mkdtemp(join(basis, ORDNER_PRAEFIX));
    const l: Lauf = { ordner, e, nice: v.nice, osd: v.osd, tiffcp: v.tiffcp, ende: Date.now() + e.gesamtMs };
    try {
      if (mimeTyp === "application/pdf") {
        const datei = join(ordner, "eingabe.pdf");
        await writeFile(datei, inhalt);
        return await erkennePdf(l, datei);
      }
      if (mimeTyp === "image/tiff") return await erkenneTiff(l, inhalt);
      if (mimeTyp.startsWith("image/")) return await erkenneBild(l, inhalt, mimeTyp);
      throw new OcrFehler("Dieser Dateityp kann nicht per Texterkennung gelesen werden.", true);
    } finally {
      await rm(ordner, { recursive: true, force: true });
    }
  });
}
