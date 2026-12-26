// Senden über die Gmail-API (Paket „mailversand“). Getrennt von google.ts, damit der Worker keine Sendefunktion lädt; aufgerufen nur vom
// Versanddienst (src/server/dienste/mail-versand.ts).
//
// Fundstellen, nachgelesen am 26.12.2026 auf developers.google.com/workspace/gmail/api:
// - reference/rest/v1/users.messages/send: POST …/gmail/v1/users/{userId}/messages/send (Rumpf: Message) bzw. …/upload/gmail/v1/… für
//   Medien; Scope gmail.send genügt.
// - reference/rest/v1/users.messages, Felder „raw“ (ganze Nachricht nach RFC 2822, base64url) und „threadId“: In einen Gesprächsfaden kommt
//   eine Nachricht, wenn 1. threadId angegeben ist, 2. References und In-Reply-To dem RFC 2822 entsprechen und 3. der Betreff übereinstimmt.
// - guides/uploads: „multipart“ für Metadaten samt Medien (erst JSON, dann message/rfc822). Für `raw` im JSON-Rumpf nennt Google keine
//   Größengrenze; über 5 MB (Beispielwert dort für „kleine“ Uploads) geht die Nachricht deshalb über den Upload-Weg.
// Nicht belegt und deshalb nirgends vorausgesetzt: dass Gmail die Message-ID der App unverändert lässt. Gespeichert wird zusätzlich die Id von Gmail.

import { randomUUID } from "node:crypto";
import type { MailAusgang } from "@/server/mail/ausgang";
import { erneuereTokenMitScopes, type ClientDaten } from "./google";
import { anfrage, GoogleAbgelehntFehler, GoogleNichtErreichbarFehler, GoogleTokenUngueltigFehler, wirfFuerStatus } from "./http";
import { GMAIL_SENDE_SCOPE } from "./oauth";
import { GMAIL_KOSTEN, imTakt } from "./takt";
import { aktuelleZiele, type GoogleZiele } from "./ziele";

export const UPLOAD_AB_BYTES = 5 * 1024 * 1024;
/** Unter HAENGT_NACH_MS (src/lib/mail/regeln.ts), auch mit den Pausen des Takts bei einer Ratenbegrenzung. */
const ZEITLIMIT_MS = 120_000;

export const MELDUNG_SENDEN_FEHLT = "Google erlaubt der App das Senden nicht (mehr). Bitte unter Einstellungen › E-Mail-Versand „Senden erlauben“ wählen.";

/** Zugriffstoken fürs Senden; prüft die Scopes, die Google für dieses Token nennt. Vor dem Senden aufrufen: Scheitert es, ist nichts hinausgegangen. */
export async function holeSendeToken(refreshToken: string, client: ClientDaten, ziele: GoogleZiele = aktuelleZiele()): Promise<{ ok: true; accessToken: string } | { ok: false; meldung: string }> {
  try {
    const t = await erneuereTokenMitScopes(refreshToken, client, ziele);
    if (t.scopes && !t.scopes.includes(GMAIL_SENDE_SCOPE)) return { ok: false, meldung: MELDUNG_SENDEN_FEHLT };
    return { ok: true, accessToken: t.accessToken };
  } catch (fehler) {
    if (fehler instanceof GoogleTokenUngueltigFehler) return { ok: false, meldung: "Google hat den Zugriff widerrufen. Bitte das Postfach neu verbinden (Einstellungen › Automatik › Gmail)." };
    return { ok: false, meldung: "Google war nicht erreichbar. Bitte später erneut versuchen." };
  }
}

/** Sendet genau einmal. `imTakt` wiederholt nur eine Ablehnung wegen Ratenbegrenzung (429/403), bei der Google nichts angenommen hat. */
export async function sendeGmail(accessToken: string, mime: Buffer, threadId: string | null, ziele: GoogleZiele = aktuelleZiele()): Promise<MailAusgang> {
  const meta = threadId ? { threadId } : {};
  const kopf = { authorization: `Bearer ${accessToken}`, accept: "application/json" };
  let pfad = "/gmail/v1/users/me/messages/send";
  let init: { headers: Record<string, string>; body: string };
  if (mime.length <= UPLOAD_AB_BYTES) {
    init = { headers: { ...kopf, "content-type": "application/json" }, body: JSON.stringify({ ...meta, raw: mime.toString("base64url") }) };
  } else {
    // Die Nachricht ist reines ASCII (mime.ts), die Grenze zufällig: kein Konflikt mit dem Inhalt.
    const grenze = `immo-${randomUUID()}`;
    pfad = `/upload${pfad}?uploadType=multipart`;
    init = {
      headers: { ...kopf, "content-type": `multipart/related; boundary=${grenze}` },
      body: `--${grenze}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${grenze}\r\nContent-Type: message/rfc822\r\n\r\n${mime.toString("latin1")}\r\n--${grenze}--`,
    };
  }
  try {
    const a = await imTakt(GMAIL_KOSTEN.senden, async () => {
      const antwort = await anfrage(`${ziele.gmail}${pfad}`, { method: "POST", ...init }, 1_000_000, ZEITLIMIT_MS);
      if (antwort.status !== 200) wirfFuerStatus(antwort, "Gmail senden", [accessToken]);
      return antwort;
    });
    let gmailId: unknown = null;
    try {
      gmailId = (JSON.parse(a.text) as { id?: unknown }).id;
    } catch {
      // 200 heißt angenommen, auch wenn die Antwort nicht lesbar ist
    }
    return { art: "gesendet", gmailId: typeof gmailId === "string" ? gmailId.slice(0, 200) : null, abgelehnt: [] };
  } catch (fehler) {
    console.error("Gmail-Versand:", fehler instanceof Error ? fehler.name : "Fehler", (fehler as { ursache?: string }).ursache ?? "");
    if (fehler instanceof GoogleNichtErreichbarFehler) {
      // Netzfehler, Zeitlimit und 5xx: Google kann die Nachricht schon angenommen haben.
      return fehler.ursache === "ratenbegrenzung" ? { art: "fehlgeschlagen", meldung: "Google begrenzt gerade die Zugriffe. Bitte in einigen Minuten erneut versuchen." } : { art: "unklar" };
    }
    if (fehler instanceof GoogleTokenUngueltigFehler) return { art: "fehlgeschlagen", meldung: "Google hat den Zugriff widerrufen. Bitte das Postfach neu verbinden (Einstellungen › Automatik › Gmail)." };
    if (fehler instanceof GoogleAbgelehntFehler) {
      // Gesprächsfaden in diesem Postfach unbekannt (z. B. nach dem Wechsel des Postfachs): abgelehnt, also nichts hinausgegangen – dann ohne ihn.
      if (fehler.status === 404 && threadId) return sendeGmail(accessToken, mime, null, ziele);
      if (fehler.ursache === "zu-gross") return { art: "unklar" }; // Antwort (nicht die Nachricht) zu groß, Status unbekannt
      if (fehler.ursache === "scope-fehlt") return { art: "fehlgeschlagen", meldung: MELDUNG_SENDEN_FEHLT };
      if (fehler.ursache === "api-aus") return { art: "fehlgeschlagen", meldung: "Die Gmail API ist im Google-Projekt nicht aktiviert." };
      if (fehler.ursache === "tageslimit") return { art: "fehlgeschlagen", meldung: "Das Tageslimit von Google ist erreicht. Bitte morgen erneut versuchen." };
      return { art: "fehlgeschlagen", meldung: `Google hat die Nachricht abgelehnt (Code ${fehler.status}).` };
    }
    return { art: "unklar" };
  }
}
