import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";

// Verschlüsselung kleiner Geheimnisse (z. B. Gmail-Refresh-Token) mit AES-256-GCM.
// Der Schlüssel wird je Zweck per HKDF-SHA256 aus der Schlüsselbasis abgeleitet, damit ein Zweck
// nie die Daten eines anderen entschlüsseln kann.
// Format: "v1.<iv>.<tag>.<chiffre>" (jeweils base64url).
//
// Schlüsselbasis: GEHEIMNIS_SCHLUESSEL, wenn gesetzt, sonst AUTH_SECRET (so war es bis 0.2.18). Ist
// GEHEIMNIS_SCHLUESSEL gesetzt, wird damit verschlüsselt; beim Entschlüsseln wird zusätzlich AUTH_SECRET
// versucht, damit vorher gespeicherte Werte lesbar bleiben (Wechsel: docs/betrieb/sicherung.md).

const VERSION = "v1";
const SALZ = "immo-handler/secret-box";

/** Umgebung (Standard: process.env), in Tests ersetzbar. */
type SchluesselUmgebung = Record<string, string | undefined>;

/** Schlüsselbasis für neue Werte. */
export function aktuelleSchluesselbasis(env: SchluesselUmgebung = process.env): string {
  return env.GEHEIMNIS_SCHLUESSEL || env.AUTH_SECRET || "";
}

/** Alle Schlüsselbasen, mit denen gespeicherte Werte gelesen werden: zuerst die aktuelle, dann AUTH_SECRET. */
export function lesbareSchluesselbasen(env: SchluesselUmgebung = process.env): string[] {
  return [...new Set([aktuelleSchluesselbasis(env), env.AUTH_SECRET ?? ""].filter(Boolean))];
}

function schluessel(zweck: string, geheimnis: string): Buffer {
  if (!geheimnis) throw new Error("Weder GEHEIMNIS_SCHLUESSEL noch AUTH_SECRET ist gesetzt.");
  if (!zweck) throw new Error("Zweck fehlt.");
  return Buffer.from(hkdfSync("sha256", geheimnis, SALZ, `zweck:${zweck}`, 32));
}

export function verschluesseln(klartext: string, zweck: string, geheimnis = aktuelleSchluesselbasis()): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", schluessel(zweck, geheimnis), iv);
  cipher.setAAD(Buffer.from(zweck));
  const chiffre = Buffer.concat([cipher.update(klartext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv, tag, chiffre].map((t) => (typeof t === "string" ? t : t.toString("base64url"))).join(".");
}

/** Entschlüsselt mit der ersten passenden Schlüsselbasis; wirft, wenn keine passt. */
export function entschluesseln(
  box: string,
  zweck: string,
  geheimnisse: string | readonly string[] = lesbareSchluesselbasen(),
): string {
  const teile = box.split(".");
  if (teile.length !== 4 || teile[0] !== VERSION) throw new Error("Unbekanntes Format.");
  const [, iv, tag, chiffre] = teile.map((t) => Buffer.from(t, "base64url"));
  if (iv.length !== 12 || tag.length !== 16) throw new Error("Unbekanntes Format.");
  const liste = typeof geheimnisse === "string" ? [geheimnisse] : geheimnisse;
  if (liste.length === 0) schluessel(zweck, "");
  let letzterFehler: unknown;
  for (const geheimnis of liste) {
    try {
      const decipher = createDecipheriv("aes-256-gcm", schluessel(zweck, geheimnis), iv);
      decipher.setAAD(Buffer.from(zweck));
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(chiffre), decipher.final()]).toString("utf8");
    } catch (fehler) {
      letzterFehler = fehler;
    }
  }
  throw letzterFehler;
}
