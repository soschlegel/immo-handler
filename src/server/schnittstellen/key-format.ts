// API-Keys: Erzeugung, Hash, Präfix und Gültigkeit. Reine Funktionen (nur node:crypto).

import { createHash, randomBytes } from "node:crypto";

export const KEY_ANFANG = "immo_";
/** Zeichen des Präfixes nach „immo_“ (zur Anzeige, eindeutig gespeichert). */
const PRAEFIX_ZEICHEN = 8;
/** 32 Byte Zufall → 43 Zeichen base64url. */
const ZUFALL_BYTES = 32;
const MUSTER = /^immo_[A-Za-z0-9_-]{32,100}$/;

export interface NeuerKey {
  /** Vollständiger Key – nur einmal an die Person zurückgeben, nie speichern oder protokollieren. */
  key: string;
  praefix: string;
  hash: string;
}

/** SHA-256 des vollständigen Keys (hex). */
export function hashKey(key: string): string {
  return createHash("sha256").update(key, "utf8").digest("hex");
}

/** Präfix zur Anzeige, z. B. „immo_Ab3dE6gH“. */
export function praefixAus(key: string): string {
  return key.slice(0, KEY_ANFANG.length + PRAEFIX_ZEICHEN);
}

/** true, wenn der Text die Form eines Keys hat (nur Vorprüfung, sagt nichts über Gültigkeit). */
export function siehtAusWieKey(text: string): boolean {
  return MUSTER.test(text);
}

export function erzeugeKey(zufall: (n: number) => Buffer = randomBytes): NeuerKey {
  const key = KEY_ANFANG + zufall(ZUFALL_BYTES).toString("base64url");
  return { key, praefix: praefixAus(key), hash: hashKey(key) };
}

/** Key aus `Authorization: Bearer <key>`, sonst null. */
export function keyAusKopf(kopf: string | null | undefined): string | null {
  if (!kopf) return null;
  const m = /^Bearer\s+(\S+)\s*$/i.exec(kopf);
  return m && siehtAusWieKey(m[1]) ? m[1] : null;
}

export interface KeyZustand {
  widerrufenAm: Date | null;
  laeuftAbAm: Date | null;
}

export type KeyStatus = "aktiv" | "widerrufen" | "abgelaufen";

export function keyStatus(k: KeyZustand, jetzt: Date = new Date()): KeyStatus {
  if (k.widerrufenAm) return "widerrufen";
  if (k.laeuftAbAm && k.laeuftAbAm.getTime() <= jetzt.getTime()) return "abgelaufen";
  return "aktiv";
}

export function keyIstGueltig(k: KeyZustand, jetzt: Date = new Date()): boolean {
  return keyStatus(k, jetzt) === "aktiv";
}

/** `zuletztGenutztAm` höchstens einmal je Minute schreiben. */
export const NUTZUNG_INTERVALL_MS = 60_000;

export function nutzungFaellig(zuletzt: Date | null, jetzt: Date = new Date()): boolean {
  return !zuletzt || jetzt.getTime() - zuletzt.getTime() >= NUTZUNG_INTERVALL_MS;
}

/**
 * Ende des Kalendertags `datum` (00:00 UTC, wie `leseDatum` liefert) in Deutschland: der Zeitpunkt,
 * ab dem ein Key mit diesem „gültig bis“-Datum abgelaufen ist (Mitternacht danach, Europe/Berlin).
 */
export function endeDesTagesBerlin(datum: Date): Date {
  const mitternachtUtc = Date.UTC(datum.getUTCFullYear(), datum.getUTCMonth(), datum.getUTCDate() + 1);
  // Versatz Berlin gegenüber UTC zu diesem Zeitpunkt (1 oder 2 Stunden).
  const teile = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date(mitternachtUtc))
    .find((t) => t.type === "hour");
  const stunden = Number(teile?.value ?? 0);
  return new Date(mitternachtUtc - stunden * 60 * 60 * 1000);
}
