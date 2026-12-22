// Schlüssel des Kontoabgleichs (Paket „konto“): keyed Hashes (HMAC-SHA256) für Fingerabdrücke, IBANs und Namen.
// Der Schlüssel wird je Zweck per HKDF aus der Schlüsselbasis der Installation abgeleitet (wie secret-box:
// GEHEIMNIS_SCHLUESSEL, sonst AUTH_SECRET). Ohne Schlüssel lässt sich aus einem Hash weder IBAN noch Name
// zurückrechnen oder durch Probieren finden. Wechselt die Schlüsselbasis, passen gemerkte Zuordnungen und
// Fingerabdrücke nicht mehr (Folge: Vorschläge statt sicherer Treffer, ein erneuter Import gilt als neu).

import { createHmac, hkdfSync } from "node:crypto";
import { aktuelleSchluesselbasis } from "@/server/secret-box";

const SALZ = "immo-handler/kontoabgleich";
const schluessel = new Map<string, Buffer>();

function schluesselFuer(zweck: string): Buffer {
  const basis = aktuelleSchluesselbasis();
  if (!basis) throw new Error("Weder GEHEIMNIS_SCHLUESSEL noch AUTH_SECRET ist gesetzt.");
  const k = `${zweck}\u0000${basis}`;
  let s = schluessel.get(k);
  if (!s) {
    s = Buffer.from(hkdfSync("sha256", basis, SALZ, `zweck:${zweck}`, 32));
    schluessel.set(k, s);
  }
  return s;
}

function hmac(zweck: string, wert: string): string {
  return createHmac("sha256", schluesselFuer(zweck)).update(wert, "utf8").digest("base64url");
}

/** Fingerabdruck eines Umsatzes aus seiner Grundlage (`fingerabdruckGrundlagen`). */
export const fingerabdruck = (grundlage: string) => hmac("fingerabdruck", grundlage);

/** IBAN (ohne Leerzeichen, Großbuchstaben) → Hash. */
export const ibanHash = (iban: string) => hmac("iban", iban.replace(/\s/g, "").toUpperCase());

/** Name der Gegenseite (Normalform) → Hash. */
export const nameHash = (normalform: string) => hmac("name", normalform);

/** Anzeige einer IBAN ohne Klartext: Ländercode und die letzten vier Stellen, z. B. „DE…2051“. */
export function maskiereIban(iban: string): string {
  const t = iban.replace(/\s/g, "").toUpperCase();
  return `${t.slice(0, 2)}…${t.slice(-4)}`;
}
