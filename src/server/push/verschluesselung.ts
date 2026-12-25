// Web Push ohne Fremdbibliothek (Paket „erinnerungen“): Verschlüsselung der Nachricht nach RFC 8291 (aes128gcm nach
// RFC 8188) und Anmeldung beim Push-Dienst mit VAPID nach RFC 8292 (JWT mit ES256). Nur `node:crypto`.
//
// Entscheidung (Agent): keine Bibliothek `web-push`. Sie sendet selbst über `https.request` (eigener Agent, eigene
// Namensauflösung) und brächte vier Abhängigkeiten mit; hier entsteht nur Kopfzeilen und Rumpf, gesendet wird über
// den gesicherten Abruf-Weg (`src/server/abruf/push.ts`). Geprüft gegen die Zwischenwerte aus RFC 8291 Anhang A.
//
// Ablauf (RFC 8291 Abschnitt 3.4, ein Datensatz, ohne Auffüllung):
//   ecdh_secret = ECDH(as_private, ua_public); key_info = "WebPush: info" 0x00 ua_public as_public
//   IKM   = HKDF(salt = auth_secret, ikm = ecdh_secret, info = key_info, 32)
//   CEK   = HKDF(salt, IKM, "Content-Encoding: aes128gcm" 0x00, 16); NONCE = HKDF(salt, IKM, "Content-Encoding: nonce" 0x00, 12)
//   Rumpf = salt(16) rs(4, 4096) idlen(1 = 65) as_public(65) AES-128-GCM(CEK, NONCE, Klartext 0x02) Tag(16)

import { createCipheriv, createECDH, createPrivateKey, generateKeyPairSync, hkdfSync, randomBytes, sign, type KeyObject } from "node:crypto";

export const DATENSATZ_GROESSE = 4096;
/** Höchste Klartextlänge eines Datensatzes (4096 − 16 Tag − 1 Trenner − 86 Kopf); Push-Dienste nehmen etwa 4 KB. */
export const MAX_KLARTEXT = 3993;

const b64u = (b: Buffer | Uint8Array) => Buffer.from(b).toString("base64url");
const aus64 = (s: string) => Buffer.from(s, "base64url");

function hkdf(salt: Buffer, ikm: Buffer, info: Buffer, laenge: number): Buffer {
  return Buffer.from(hkdfSync("sha256", ikm, salt, info, laenge));
}

export interface AboSchluessel {
  /** öffentlicher Schlüssel des Browsers (P-256, unkomprimiert, base64url) */
  p256dh: string;
  /** Authentifizierungsgeheimnis (16 Byte, base64url) */
  auth: string;
}

/** Nur für Tests: feste Werte statt Zufall. */
export interface FesteWerte {
  salz?: Buffer;
  /** privater Schlüssel des Absenders (32 Byte) */
  absenderPrivat?: Buffer;
}

export class PushSchluesselFehler extends Error {}

/** Verschlüsselt den Klartext für ein Abonnement (aes128gcm). */
export function verschluessle(klartext: Buffer, abo: AboSchluessel, fest: FesteWerte = {}): Buffer {
  if (klartext.length > MAX_KLARTEXT) throw new PushSchluesselFehler("Nachricht zu lang.");
  const uaPublic = aus64(abo.p256dh);
  const authSecret = aus64(abo.auth);
  if (uaPublic.length !== 65 || uaPublic[0] !== 0x04 || authSecret.length !== 16) throw new PushSchluesselFehler("Schlüssel des Abonnements ungültig.");
  const ecdh = createECDH("prime256v1");
  if (fest.absenderPrivat) ecdh.setPrivateKey(fest.absenderPrivat);
  else ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  let ecdhSecret: Buffer;
  try {
    ecdhSecret = ecdh.computeSecret(uaPublic);
  } catch {
    throw new PushSchluesselFehler("Schlüssel des Abonnements ungültig.");
  }
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0", "latin1"), uaPublic, asPublic]);
  const ikm = hkdf(authSecret, ecdhSecret, keyInfo, 32);
  const salz = fest.salz ?? randomBytes(16);
  const cek = hkdf(salz, ikm, Buffer.from("Content-Encoding: aes128gcm\0", "latin1"), 16);
  const nonce = hkdf(salz, ikm, Buffer.from("Content-Encoding: nonce\0", "latin1"), 12);
  const chiffre = createCipheriv("aes-128-gcm", cek, nonce);
  const inhalt = Buffer.concat([chiffre.update(Buffer.concat([klartext, Buffer.from([0x02])])), chiffre.final(), chiffre.getAuthTag()]);
  const kopf = Buffer.alloc(21);
  salz.copy(kopf, 0);
  kopf.writeUInt32BE(DATENSATZ_GROESSE, 16);
  kopf.writeUInt8(asPublic.length, 20);
  return Buffer.concat([kopf, asPublic, inhalt]);
}

export interface VapidSchluessel {
  /** öffentlich, unkomprimierter Punkt (65 Byte) als base64url – geht als applicationServerKey an den Browser */
  oeffentlich: string;
  /** privat als JWK (d, x, y); nur verschlüsselt gespeichert */
  privatJwk: { kty: "EC"; crv: "P-256"; d: string; x: string; y: string };
}

/** Neues VAPID-Schlüsselpaar (P-256). */
export function erzeugeVapidSchluessel(): VapidSchluessel {
  const { privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const jwk = privateKey.export({ format: "jwk" }) as { d: string; x: string; y: string };
  return {
    oeffentlich: b64u(Buffer.concat([Buffer.from([0x04]), aus64(jwk.x), aus64(jwk.y)])),
    privatJwk: { kty: "EC", crv: "P-256", d: jwk.d, x: jwk.x, y: jwk.y },
  };
}

function privaterSchluessel(v: VapidSchluessel): KeyObject {
  return createPrivateKey({ key: v.privatJwk, format: "jwk" });
}

/** VAPID-Kopfzeile `Authorization: vapid t=…, k=…` für den Ursprung des Endpunkts; gültig 12 Stunden. */
export function vapidKopf(endpunkt: string, v: VapidSchluessel, subjekt: string, jetzt: Date = new Date()): string {
  const aud = new URL(endpunkt).origin;
  const kopf = b64u(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const exp = Math.floor(jetzt.getTime() / 1000) + 12 * 3600;
  const inhalt = b64u(Buffer.from(JSON.stringify({ aud, exp, sub: subjekt })));
  const daten = `${kopf}.${inhalt}`;
  const signatur = sign("sha256", Buffer.from(daten), { key: privaterSchluessel(v), dsaEncoding: "ieee-p1363" });
  return `vapid t=${daten}.${b64u(signatur)}, k=${v.oeffentlich}`;
}

/** Kopfzeilen und Rumpf einer Push-Nachricht (RFC 8030): verschlüsselt, mit VAPID, TTL 1 Tag. */
export function pushAnfrage(
  endpunkt: string,
  abo: AboSchluessel,
  nachricht: unknown,
  v: VapidSchluessel,
  subjekt: string,
  { jetzt = new Date(), dringend = false }: { jetzt?: Date; dringend?: boolean } = {},
): { kopf: Record<string, string>; rumpf: Buffer } {
  const rumpf = verschluessle(Buffer.from(JSON.stringify(nachricht), "utf8"), abo);
  return {
    rumpf,
    kopf: {
      authorization: vapidKopf(endpunkt, v, subjekt, jetzt),
      "content-encoding": "aes128gcm",
      "content-type": "application/octet-stream",
      "content-length": String(rumpf.length),
      ttl: "86400",
      urgency: dringend ? "high" : "normal",
    },
  };
}
