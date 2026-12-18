import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

// Verschlüsselung kleiner Geheimnisse (z. B. Gmail-Refresh-Token) mit AES-256-GCM.
// Der Schlüssel wird je Zweck per HKDF-SHA256 aus AUTH_SECRET abgeleitet, damit ein Zweck
// nie die Daten eines anderen entschlüsseln kann.
// Format: "v1.<iv>.<tag>.<chiffre>" (jeweils base64url).

const VERSION = "v1";
const SALZ = "immo-handler/secret-box";

function schluessel(zweck: string, geheimnis: string): Buffer {
  if (!geheimnis) throw new Error("AUTH_SECRET ist nicht gesetzt.");
  if (!zweck) throw new Error("Zweck fehlt.");
  return Buffer.from(hkdfSync("sha256", geheimnis, SALZ, `zweck:${zweck}`, 32));
}

export function verschluesseln(klartext: string, zweck: string, geheimnis = process.env.AUTH_SECRET ?? ""): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", schluessel(zweck, geheimnis), iv);
  cipher.setAAD(Buffer.from(zweck));
  const chiffre = Buffer.concat([cipher.update(klartext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv, tag, chiffre].map((t) => (typeof t === "string" ? t : t.toString("base64url"))).join(".");
}

export function entschluesseln(box: string, zweck: string, geheimnis = process.env.AUTH_SECRET ?? ""): string {
  const teile = box.split(".");
  if (teile.length !== 4 || teile[0] !== VERSION) throw new Error("Unbekanntes Format.");
  const [, iv, tag, chiffre] = teile.map((t) => Buffer.from(t, "base64url"));
  if (iv.length !== 12 || tag.length !== 16) throw new Error("Unbekanntes Format.");
  const decipher = createDecipheriv("aes-256-gcm", schluessel(zweck, geheimnis), iv);
  decipher.setAAD(Buffer.from(zweck));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(chiffre), decipher.final()]).toString("utf8");
}
