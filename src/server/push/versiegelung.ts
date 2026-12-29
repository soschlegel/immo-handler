// Versiegeln mit einem öffentlichen Schlüssel (Paket „mieteradresse“): Der Eingang der Mieter speichert Abonnements für Mitteilungen aufs
// Gerät so, dass er sie danach selbst nicht mehr lesen kann; den privaten Schlüssel haben nur Verwaltung und Worker. Nur `node:crypto`.
//
// Ablauf: Einmal-Schlüsselpaar (X25519), gemeinsames Geheimnis mit dem öffentlichen Schlüssel des Empfängers, daraus per HKDF-SHA256 (Salz =
// beide öffentlichen Schlüssel, Zweck im Info-Feld) der Schlüssel für AES-256-GCM. Der Schlüssel gilt für genau eine Nachricht, deshalb ist
// der feste Zähler 0 als IV zulässig.
// Format: "s1.<öffentlicher Einmal-Schlüssel>.<Tag>.<Chiffre>" (base64url); damit unterscheidbar von secret-box ("v1.…").

import { createCipheriv, createDecipheriv, createPrivateKey, createPublicKey, diffieHellman, generateKeyPairSync, hkdfSync, type KeyObject } from "node:crypto";

const VERSION = "s1";
const IV = Buffer.alloc(12);

export interface SiegelSchluessel {
  /** 32 Byte, base64url; geht an den Eingang */
  oeffentlich: string;
  /** 32 Byte, base64url; nur verschlüsselt speichern */
  privat: string;
}

const alsText = (k: KeyObject, teil: "x" | "d") => (k.export({ format: "jwk" }) as Record<"x" | "d", string>)[teil];
const oeffentlicherAus = (x: string) => createPublicKey({ key: { kty: "OKP", crv: "X25519", x }, format: "jwk" });

export function erzeugeSiegelSchluessel(): SiegelSchluessel {
  const { publicKey, privateKey } = generateKeyPairSync("x25519");
  return { oeffentlich: alsText(publicKey, "x"), privat: alsText(privateKey, "d") };
}

function schluessel(geheimnis: Buffer, einmal: string, empfaenger: string, zweck: string): Buffer {
  const salz = Buffer.concat([Buffer.from(einmal, "base64url"), Buffer.from(empfaenger, "base64url")]);
  return Buffer.from(hkdfSync("sha256", geheimnis, salz, `immo-handler/versiegelung zweck:${zweck}`, 32));
}

export const istVersiegelt = (box: string): boolean => box.startsWith(`${VERSION}.`);

export function versiegle(klartext: string, empfaenger: string, zweck: string): string {
  const { publicKey, privateKey } = generateKeyPairSync("x25519");
  const einmal = alsText(publicKey, "x");
  const geheimnis = diffieHellman({ privateKey, publicKey: oeffentlicherAus(empfaenger) });
  const chiffre = createCipheriv("aes-256-gcm", schluessel(geheimnis, einmal, empfaenger, zweck), IV);
  const inhalt = Buffer.concat([chiffre.update(klartext, "utf8"), chiffre.final()]);
  return [VERSION, einmal, chiffre.getAuthTag().toString("base64url"), inhalt.toString("base64url")].join(".");
}

/** Öffnet ein Siegel; wirft bei falschem Schlüssel, Zweck oder verändertem Inhalt. */
export function oeffneSiegel(box: string, s: SiegelSchluessel, zweck: string): string {
  const [version, einmal, tag, inhalt, ...rest] = box.split(".");
  const tagBytes = Buffer.from(tag ?? "", "base64url");
  if (version !== VERSION || !einmal || inhalt === undefined || rest.length > 0 || tagBytes.length !== 16) throw new Error("Unbekanntes Format.");
  const privateKey = createPrivateKey({ key: { kty: "OKP", crv: "X25519", x: s.oeffentlich, d: s.privat }, format: "jwk" });
  const geheimnis = diffieHellman({ privateKey, publicKey: oeffentlicherAus(einmal) });
  const chiffre = createDecipheriv("aes-256-gcm", schluessel(geheimnis, einmal, s.oeffentlich, zweck), IV);
  chiffre.setAuthTag(tagBytes);
  return Buffer.concat([chiffre.update(Buffer.from(inhalt, "base64url")), chiffre.final()]).toString("utf8");
}
