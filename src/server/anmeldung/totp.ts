// Zweiter Faktor: TOTP nach RFC 6238 (SHA-1, 6 Stellen, 30 Sekunden, ±1 Schritt) und Wiederherstellungscodes.
// Reine Funktionen, nur node:crypto.

import { createHash, createHmac, randomBytes, randomInt } from "node:crypto";

export const TOTP_SCHRITT_SEKUNDEN = 30;
export const TOTP_STELLEN = 6;
/** Erlaubte Abweichung in Zeitschritten (vor und zurück). */
export const TOTP_FENSTER = 1;
const GEHEIMNIS_BYTES = 20;

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Kodieren(daten: Buffer): string {
  let bits = 0;
  let wert = 0;
  let aus = "";
  for (const byte of daten) {
    wert = (wert << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      aus += BASE32[(wert >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) aus += BASE32[(wert << (5 - bits)) & 31];
  return aus;
}

export function base32Dekodieren(text: string): Buffer {
  const sauber = text.replace(/[\s=]/g, "").toUpperCase();
  let bits = 0;
  let wert = 0;
  const bytes: number[] = [];
  for (const zeichen of sauber) {
    const i = BASE32.indexOf(zeichen);
    if (i < 0) throw new Error("Ungültiges Base32.");
    wert = (wert << 5) | i;
    bits += 5;
    if (bits >= 8) {
      bytes.push((wert >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/** Neues Geheimnis (160 Bit) als Base32. */
export function erzeugeTotpGeheimnis(): string {
  return base32Kodieren(randomBytes(GEHEIMNIS_BYTES));
}

/** Zeitschritt zu einem Zeitpunkt. */
export function zeitschritt(jetzt: number = Date.now()): number {
  return Math.floor(jetzt / 1000 / TOTP_SCHRITT_SEKUNDEN);
}

/** HOTP-Wert (RFC 4226) für einen Zähler; `stellen` für die Testvektoren aus RFC 6238 (8 Stellen). */
export function hotp(geheimnis: Buffer, zaehler: number, stellen = TOTP_STELLEN): string {
  const nachricht = Buffer.alloc(8);
  nachricht.writeBigUInt64BE(BigInt(zaehler));
  const hmac = createHmac("sha1", geheimnis).update(nachricht).digest();
  const versatz = hmac[hmac.length - 1] & 0x0f;
  const binaer = hmac.readUInt32BE(versatz) & 0x7fffffff;
  return String(binaer % 10 ** stellen).padStart(stellen, "0");
}

/**
 * Prüft einen Code. Liefert den getroffenen Zeitschritt oder null. Ein Schritt, der nicht größer als
 * `letzterSchritt` ist, gilt nicht mehr (ein Code ist nicht zweimal verwendbar).
 */
export function pruefeTotp(
  geheimnisBase32: string,
  code: string,
  jetzt: number = Date.now(),
  letzterSchritt: number | null = null,
): number | null {
  const eingabe = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(eingabe)) return null;
  const geheimnis = base32Dekodieren(geheimnisBase32);
  const mitte = zeitschritt(jetzt);
  let treffer: number | null = null;
  // Alle Schritte des Fensters rechnen (gleiche Laufzeit, egal welcher trifft).
  for (let d = -TOTP_FENSTER; d <= TOTP_FENSTER; d++) {
    const schritt = mitte + d;
    if (hotp(geheimnis, schritt) === eingabe && (letzterSchritt === null || schritt > letzterSchritt)) treffer ??= schritt;
  }
  return treffer;
}

/** Adresse für Authenticator-Apps (Schlüssel-URI-Format). */
export function otpauthAdresse(geheimnisBase32: string, konto: string, aussteller = "Immobilienverwaltung"): string {
  const name = encodeURIComponent(`${aussteller}:${konto}`);
  const parameter = new URLSearchParams({
    secret: geheimnisBase32,
    issuer: aussteller,
    algorithm: "SHA1",
    digits: String(TOTP_STELLEN),
    period: String(TOTP_SCHRITT_SEKUNDEN),
  });
  return `otpauth://totp/${name}?${parameter.toString()}`;
}

// ---------------------------------------------------------------------------
// Wiederherstellungscodes
// ---------------------------------------------------------------------------

export const ANZAHL_WIEDERHERSTELLUNGSCODES = 10;
const CODE_ZEICHEN = "abcdefghjkmnpqrstuvwxyz23456789";

/** Ein Code wie „k7m2-x9pq-4rtz“ (12 Zeichen aus 31, etwa 59 Bit). */
export function erzeugeWiederherstellungsCode(): string {
  let roh = "";
  for (let i = 0; i < 12; i++) roh += CODE_ZEICHEN[randomInt(CODE_ZEICHEN.length)];
  return `${roh.slice(0, 4)}-${roh.slice(4, 8)}-${roh.slice(8)}`;
}

/** Normalisiert Eingaben (Groß/klein, Leerzeichen, Bindestriche) und liefert SHA-256 (hex). */
export function hashWiederherstellungsCode(code: string): string {
  const sauber = code.toLowerCase().replace(/[\s-]/g, "");
  return createHash("sha256").update(`wiederherstellung:${sauber}`, "utf8").digest("hex");
}

/** true, wenn die Eingabe wie ein Wiederherstellungscode aussieht (statt wie ein 6-stelliger TOTP-Code). */
export function siehtAusWieWiederherstellungsCode(eingabe: string): boolean {
  return /^[a-z0-9]{12}$/.test(eingabe.toLowerCase().replace(/[\s-]/g, ""));
}
