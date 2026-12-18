// Passwörter der Mieter-Konten: Regeln, Hash (Argon2id aus node:crypto) und zeitkonstanter Vergleich.
// Nur node:crypto, keine Datenbank. Das Passwort selbst wird nie gespeichert oder protokolliert.

import { argon2, randomBytes, timingSafeEqual } from "node:crypto";

export const PASSWORT_MIN = 12;
export const PASSWORT_MAX = 200;

/** Parameter nach OWASP-Empfehlung für Argon2id (19 MiB, 2 Durchläufe, 1 Faden). */
export const STANDARD_PARAMETER = { memory: 19_456, passes: 2, parallelism: 1 } as const;
const SALZ_BYTES = 16;
const HASH_BYTES = 32;

/** Grenzen beim Lesen gespeicherter Parameter (schützt vor absurden Werten aus der Datenbank). */
const GRENZEN = { memory: [8_192, 1_048_576], passes: [1, 20], parallelism: [1, 16] } as const;

export interface HashParameter {
  memory: number;
  passes: number;
  parallelism: number;
}

/** Prüft die Regeln für ein neues Passwort; liefert die Meldung oder null. */
export function pruefePasswortRegeln(passwort: string, email: string | null): string | null {
  const laenge = [...passwort].length;
  if (laenge < PASSWORT_MIN) return `Das Passwort braucht mindestens ${PASSWORT_MIN} Zeichen.`;
  if (laenge > PASSWORT_MAX) return `Das Passwort darf höchstens ${PASSWORT_MAX} Zeichen haben.`;
  if (email && passwort.trim().toLowerCase() === email.trim().toLowerCase()) {
    return "Das Passwort darf nicht die E-Mail-Adresse sein.";
  }
  return null;
}

function leiteAb(passwort: string, salz: Buffer, p: HashParameter, laenge: number): Promise<Buffer> {
  return new Promise((ok, fehler) => {
    argon2(
      "argon2id",
      { message: Buffer.from(passwort.normalize("NFC"), "utf8"), nonce: salz, tagLength: laenge, ...p },
      (e, schluessel) => (e ? fehler(e) : ok(schluessel)),
    );
  });
}

/** Hash im PHC-Format: `$argon2id$v=19$m=19456,t=2,p=1$<salz>$<hash>` (base64 ohne Auffüllung). */
export async function hashPasswort(passwort: string, p: HashParameter = STANDARD_PARAMETER): Promise<string> {
  if ([...passwort].length > PASSWORT_MAX) throw new Error("Passwort zu lang.");
  const salz = randomBytes(SALZ_BYTES);
  const hash = await leiteAb(passwort, salz, p, HASH_BYTES);
  const b64 = (b: Buffer) => b.toString("base64").replace(/=+$/, "");
  return `$argon2id$v=19$m=${p.memory},t=${p.passes},p=${p.parallelism}$${b64(salz)}$${b64(hash)}`;
}

interface GelesenerHash {
  parameter: HashParameter;
  salz: Buffer;
  hash: Buffer;
}

function imBereich(wert: number, [min, max]: readonly [number, number]): boolean {
  return Number.isInteger(wert) && wert >= min && wert <= max;
}

/** Liest einen gespeicherten Hash; null bei unbekanntem Format oder unzulässigen Parametern. */
export function leseHash(gespeichert: string): GelesenerHash | null {
  const m = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]{16,})\$([A-Za-z0-9+/]{16,})$/.exec(gespeichert);
  if (!m) return null;
  const parameter = { memory: Number(m[1]), passes: Number(m[2]), parallelism: Number(m[3]) };
  if (
    !imBereich(parameter.memory, GRENZEN.memory) ||
    !imBereich(parameter.passes, GRENZEN.passes) ||
    !imBereich(parameter.parallelism, GRENZEN.parallelism)
  ) {
    return null;
  }
  return { parameter, salz: Buffer.from(m[4], "base64"), hash: Buffer.from(m[5], "base64") };
}

/** Vergleicht ein Passwort mit einem gespeicherten Hash (zeitkonstant). Unbekanntes Format → false. */
export async function pruefePasswort(passwort: string, gespeichert: string): Promise<boolean> {
  const gelesen = leseHash(gespeichert);
  // Zu lange Eingaben werden trotzdem gerechnet (gekürzt), damit die Antwortzeit nichts verrät.
  const eingabe = [...passwort].slice(0, PASSWORT_MAX).join("");
  if (!gelesen) {
    await leiteAb(eingabe, Buffer.alloc(SALZ_BYTES), STANDARD_PARAMETER, HASH_BYTES);
    return false;
  }
  const berechnet = await leiteAb(eingabe, gelesen.salz, gelesen.parameter, gelesen.hash.length);
  return berechnet.length === gelesen.hash.length && timingSafeEqual(berechnet, gelesen.hash) && passwort.length === eingabe.length;
}

let platzhalter: Promise<string> | null = null;

/**
 * Hash eines zufälligen Passworts für unbekannte Adressen: Die Anmeldung rechnet dann trotzdem einen Hash
 * mit denselben Parametern, damit die Antwortzeit nicht verrät, ob es das Konto gibt.
 */
export function platzhalterHash(): Promise<string> {
  platzhalter ??= hashPasswort(randomBytes(24).toString("base64url"));
  return platzhalter;
}

