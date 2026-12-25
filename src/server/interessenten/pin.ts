// PIN der persönlichen Einladungslinks (Paket „interessenten“): zweiter Ausweis neben dem Token, auf einem anderen Weg weitergegeben.
//
// - Die App würfelt sechs Ziffern; eine selbst gewählte PIN gibt es nicht. Gespeichert wird nur Argon2id wie bei den Passwörtern: Eine
//   Million Möglichkeiten wäre mit einem schnellen Hash aus einer Kopie der Datenbank sofort zurückgerechnet.
// - Die eigentliche Sperre ist die Zahl der Versuche (`MAX_PIN_VERSUCHE`), gezählt am Link in der Datenbank (interessentenportal.ts).
// - Nach der richtigen PIN gilt eine Freigabe: `ablauf.hmac`, unterschrieben über Link, Fassung der PIN und Ablauf. Sie enthält weder PIN
//   noch Kennungen und gilt nur für diesen Link und nur, bis PIN, Sperre oder Zeit sie ungültig machen. Schlüssel per HKDF mit eigenem Zweck.

import { createHmac, hkdfSync, randomInt, timingSafeEqual } from "node:crypto";
import { PIN_FREIGABE_MINUTEN, PIN_STELLEN } from "@/lib/interessenten/arten";
import { hashPasswort } from "@/server/anmeldung/passwort";
import { aktuelleSchluesselbasis } from "@/server/secret-box";

const DAUER_MS = PIN_FREIGABE_MINUTEN * 60_000;

/** Neue PIN mit Hash; die PIN selbst geht genau einmal an die Verwaltung. */
export async function erzeugePin(): Promise<{ pin: string; hash: string }> {
  const pin = String(randomInt(10 ** PIN_STELLEN)).padStart(PIN_STELLEN, "0");
  return { pin, hash: await hashPasswort(pin) };
}

function unterschrift(linkId: string, fassung: number, ablauf: number): Buffer {
  const basis = aktuelleSchluesselbasis();
  if (!basis) throw new Error("Weder GEHEIMNIS_SCHLUESSEL noch AUTH_SECRET ist gesetzt.");
  const schluessel = Buffer.from(hkdfSync("sha256", basis, "immo-handler/interessenten", "zweck:pin-freigabe", 32));
  return createHmac("sha256", schluessel).update(`${linkId}|${fassung}|${ablauf}`, "utf8").digest();
}

export interface Freigabe {
  wert: string;
  dauerSekunden: number;
}

export function erstelleFreigabe(linkId: string, fassung: number, jetzt = Date.now()): Freigabe {
  const ablauf = jetzt + DAUER_MS;
  return { wert: `${ablauf}.${unterschrift(linkId, fassung, ablauf).toString("base64url")}`, dauerSekunden: DAUER_MS / 1000 };
}

/** Gilt die Freigabe jetzt für diesen Link in dieser Fassung? */
export function freigabeGilt(wert: unknown, linkId: string, fassung: number, jetzt = Date.now()): boolean {
  const m = typeof wert === "string" ? /^(\d{13})\.([A-Za-z0-9_-]{43})$/.exec(wert) : null;
  if (!m) return false;
  const ablauf = Number(m[1]);
  return timingSafeEqual(Buffer.from(m[2], "base64url"), unterschrift(linkId, fassung, ablauf)) && ablauf > jetzt;
}
