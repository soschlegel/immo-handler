// Dateiablage, inhaltsadressiert: DATA_DIR/files/<erste 2 Zeichen>/<sha256>.
// Pfade entstehen ausschließlich aus dem geprüften SHA-256 (64 Hex-Zeichen), nie aus Nutzereingaben.
//
// Das Mieter-Image hat diese Ablage nicht (Paket „ablage“). Sein DATA_DIR enthält zwei flache Ordner mit Dateien namens <sha256>:
// `freigabe/` (nur lesend eingebunden, gefüllt vom Dienst mieter-dateien) und `eingang/` (eigene Uploads, bis derselbe Dienst sie übernommen
// hat, src/server/mieter-ablage/). Dieselben Funktionen lesen dort aus beiden und schreiben nur in den Eingang.

import { createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { imBrowserAnzeigbar } from "@/lib/dateitypen";
import { istMieterImage } from "@/lib/mieter-image";

/** Höchstgröße eines Uploads: 25 MB. */
export const MAX_GROESSE = 25 * 1024 * 1024;

export const ERLAUBTE_TYPEN = ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/tiff", "text/plain"] as const;
export type DateiTyp = (typeof ERLAUBTE_TYPEN)[number];

/** Dateiendungen, die zum erkannten Inhalt passen ("" = ohne Endung). */
const ENDUNGEN: Record<DateiTyp, string[]> = {
  "application/pdf": ["pdf"],
  "image/jpeg": ["jpg", "jpeg"],
  "image/png": ["png"],
  "image/webp": ["webp"],
  "image/tiff": ["tif", "tiff"],
  "text/plain": ["txt", "text", "csv", "md", "log", ""],
};

/**
 * Im Browser anzeigbar (inline); alles andere nur als Download. TIFF zeigen Browser nicht an – es wird als
 * Download ausgeliefert, angezeigt wird eine gewandelte Vorschau der ersten Seite.
 */
export function darfInlineAnzeigen(mimeTyp: string): boolean {
  return imBrowserAnzeigbar(mimeTyp);
}

function beginntMit(inhalt: Uint8Array, bytes: number[], ab = 0): boolean {
  if (inhalt.length < ab + bytes.length) return false;
  return bytes.every((b, i) => inhalt[ab + i] === b);
}

/** Klartext: gültiges UTF-8 ohne NUL und ohne nennenswert viele Steuerzeichen. */
function istKlartext(inhalt: Uint8Array): boolean {
  if (inhalt.length === 0) return false;
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(inhalt);
  } catch {
    return false;
  }
  let steuer = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c === 0) return false;
    if (c < 32 && c !== 9 && c !== 10 && c !== 13 && c !== 12) steuer++;
  }
  return steuer <= text.length / 1000;
}

/** Erkennt den Typ am Dateiinhalt (Signatur), oder null, wenn nicht erlaubt. */
export function erkenneTyp(inhalt: Uint8Array): DateiTyp | null {
  if (beginntMit(inhalt, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "application/pdf"; // %PDF-
  if (beginntMit(inhalt, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (beginntMit(inhalt, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (beginntMit(inhalt, [0x52, 0x49, 0x46, 0x46]) && beginntMit(inhalt, [0x57, 0x45, 0x42, 0x50], 8)) {
    return "image/webp"; // RIFF....WEBP
  }
  // TIFF (Scanner, auch mehrseitig): little-endian „II*\0“ oder big-endian „MM\0*“; BigTIFF („II+\0“) nicht.
  if (beginntMit(inhalt, [0x49, 0x49, 0x2a, 0x00]) || beginntMit(inhalt, [0x4d, 0x4d, 0x00, 0x2a])) return "image/tiff";
  if (istKlartext(inhalt)) return "text/plain";
  return null;
}

function endung(dateiname: string): string {
  const name = dateiname.split(/[\\/]/).pop() ?? "";
  const punkt = name.lastIndexOf(".");
  return punkt > 0 ? name.slice(punkt + 1).toLowerCase() : "";
}

/** Passt die Endung des Dateinamens zu irgendeinem erlaubten Typ? (Vorabprüfung, bevor der Inhalt da ist.) */
export function endungErlaubt(dateiname: string): boolean {
  const e = endung(dateiname);
  return Object.values(ENDUNGEN).some((liste) => liste.includes(e));
}

export type PruefErgebnis = { ok: true; mimeTyp: DateiTyp } | { ok: false; meldung: string };

/**
 * Prüft Größe, Inhalt und Endung einer hochgeladenen Datei. Der gemeldete Typ des Browsers zählt nicht;
 * die Endung muss zum erkannten Inhalt passen (eine umbenannte Datei wird abgelehnt).
 */
export function pruefeDatei(inhalt: Uint8Array, dateiname: string): PruefErgebnis {
  if (inhalt.length === 0) return { ok: false, meldung: "Die Datei ist leer." };
  if (inhalt.length > MAX_GROESSE) return { ok: false, meldung: "Die Datei ist größer als 25 MB." };
  const typ = erkenneTyp(inhalt);
  if (!typ) {
    return { ok: false, meldung: "Dieser Dateityp ist nicht erlaubt. Erlaubt sind PDF, JPEG, PNG, WebP, TIFF und Text." };
  }
  if (!ENDUNGEN[typ].includes(endung(dateiname))) {
    return { ok: false, meldung: "Der Inhalt der Datei passt nicht zu ihrer Endung." };
  }
  return { ok: true, mimeTyp: typ };
}

/** Bereinigter Dateiname für Anzeige und Download: ohne Pfad, ohne Steuerzeichen, höchstens 200 Zeichen. */
export function bereinigeDateiname(dateiname: string): string {
  const name = (dateiname.split(/[\\/]/).pop() ?? "")
    .replace(/[\u0000-\u001f\u007f"]/g, "")
    .trim()
    .slice(-200);
  return name || "datei";
}

export function sha256(inhalt: Uint8Array): string {
  return createHash("sha256").update(inhalt).digest("hex");
}

export function istSha256(wert: string): boolean {
  return /^[0-9a-f]{64}$/.test(wert);
}

/** Wurzel der Ablage (DATA_DIR/files). */
export function ablageWurzel(): string {
  return resolve(process.env.DATA_DIR || "./daten", "files");
}

/** Pfad der Datei zu einem Hash. Wirft bei allem, was kein SHA-256 ist. */
export function dateiPfad(hash: string, wurzel = ablageWurzel()): string {
  if (!istSha256(hash)) throw new Error("Ungültiger Hash für die Dateiablage.");
  return join(wurzel, hash.slice(0, 2), hash);
}

/** Ordner des Mieter-Images unter seinem Datenordner. */
export type MieterOrdner = "freigabe" | "eingang";

/** Pfad einer Datei in einem der beiden Ordner des Mieter-Images. Wirft bei allem, was kein SHA-256 ist. */
export function mieterDateiPfad(ordner: MieterOrdner, hash: string, wurzel = process.env.DATA_DIR || "./daten"): string {
  if (!istSha256(hash)) throw new Error("Ungültiger Hash für die Dateiablage.");
  return resolve(wurzel, ordner, hash);
}

/** Wo eine Datei zum Lesen liegen kann. Freigabe zweimal: Zwischen beiden Blicken kann sie aus dem Eingang dorthin gewandert sein. */
function lesePfade(hash: string): string[] {
  return istMieterImage() ? (["freigabe", "eingang", "freigabe"] as const).map((o) => mieterDateiPfad(o, hash)) : [dateiPfad(hash)];
}

/** Legt den Inhalt ab, falls noch nicht vorhanden (atomar über Umbenennen). Gibt den Hash zurück. */
export async function legeDateiAb(inhalt: Uint8Array): Promise<string> {
  const hash = sha256(inhalt);
  const ziel = istMieterImage() ? mieterDateiPfad("eingang", hash) : dateiPfad(hash);
  try {
    const s = await stat(ziel);
    if (s.size === inhalt.length) return hash;
  } catch {
    // noch nicht vorhanden
  }
  await mkdir(dirname(ziel), { recursive: true });
  const temp = `${ziel}.${randomBytes(6).toString("hex")}.tmp`;
  await writeFile(temp, inhalt);
  await rename(temp, ziel);
  return hash;
}

export async function leseAbgelegteDatei(hash: string): Promise<Buffer> {
  const pfade = lesePfade(hash);
  for (const pfad of pfade.slice(0, -1)) {
    try {
      return await readFile(pfad);
    } catch {
      // liegt am nächsten Ort
    }
  }
  return readFile(pfade.at(-1)!);
}

export async function entferneAbgelegteDatei(hash: string): Promise<void> {
  await rm(dateiPfad(hash), { force: true });
}

export async function dateiVorhanden(hash: string): Promise<boolean> {
  for (const pfad of lesePfade(hash)) {
    try {
      await stat(pfad);
      return true;
    } catch {
      // liegt am nächsten Ort oder fehlt
    }
  }
  return false;
}
