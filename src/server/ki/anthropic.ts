// KI-Auswertung über die Claude API von Anthropic. Anfrage und Auswertung der Antwort wie bisher;
// Key und Modell kommen vom wirksamen Endpunkt. Der Key bleibt im Server-Prozess.

import Anthropic from "@anthropic-ai/sdk";
import { EndgueltigerFehler, ZurueckstellenFehler } from "@/server/jobs/registry";
import type { AufrufEndpunkt } from "./endpunkt";
import { ABRECHNUNG_AUFTRAG, type KiAuftrag } from "./auftrag";
import { verdecke } from "./http";
import { OHNE_TIFF_TEXT_MELDUNG, textEinleitung, ZEITLIMIT_AUSWERTUNG_MS, ZEITLIMIT_TEST_MS, type TestErgebnis } from "./openai";
import type { KiDatei } from "./typen";

/** Für diese Modelle schaltet die API bei einer Ablehnung serverseitig auf ein Ausweichmodell um. */
const MIT_AUSWEICHMODELL = /^claude-(opus-5|fable-5|sonnet-5-5)/;

function dateiBlock(datei: KiDatei): Anthropic.Beta.BetaContentBlockParam {
  const data = datei.inhalt.toString("base64");
  switch (datei.mimeTyp) {
    case "application/pdf":
      return { type: "document", source: { type: "base64", media_type: "application/pdf", data } };
    case "image/jpeg":
    case "image/png":
    case "image/webp":
      return { type: "image", source: { type: "base64", media_type: datei.mimeTyp, data } };
    case "text/plain":
      return { type: "document", source: { type: "text", media_type: "text/plain", data: datei.inhalt.toString("utf8") } };
    case "image/tiff": {
      // TIFF nimmt die Claude API nicht an: der per Texterkennung gelesene Text, mit Hinweis auf Lesefehler.
      if (!datei.text?.trim()) throw new EndgueltigerFehler(OHNE_TIFF_TEXT_MELDUNG);
      return {
        type: "document",
        source: { type: "text", media_type: "text/plain", data: `${textEinleitung(true)}\n\n${datei.text}` },
      };
    }
    default:
      throw new EndgueltigerFehler("Dieser Dateityp kann nicht ausgewertet werden.");
  }
}

/** Fehler der Claude API einordnen: abgelehnt oder zu groß (413) → endgültig; Netz, Zeitlimit, 429, 5xx → zurückstellen. */
function ordneFehlerEin(fehler: unknown): Error {
  if (
    fehler instanceof Anthropic.AuthenticationError ||
    fehler instanceof Anthropic.PermissionDeniedError ||
    fehler instanceof Anthropic.BadRequestError ||
    fehler instanceof Anthropic.NotFoundError
  ) {
    return new EndgueltigerFehler(`Claude API lehnt die Anfrage ab (${fehler.status}).`);
  }
  if (fehler instanceof Anthropic.APIConnectionError) return new ZurueckstellenFehler("Claude API nicht erreichbar (Netz).");
  if (fehler instanceof Anthropic.APIError) {
    const status = fehler.status ?? 0;
    if (status === 413) return new EndgueltigerFehler("Die Datei ist zu groß für die KI (die Claude API nimmt sie nicht an).");
    if (status === 429 || status === 408 || status >= 500) return new ZurueckstellenFehler(`Claude API nicht erreichbar (${status}).`);
    return new Error(`Claude API: Fehler ${status || "unbekannt"}.`);
  }
  return fehler instanceof Error ? fehler : new Error(String(fehler));
}

export async function anthropicAufruf(datei: KiDatei, endpunkt: AufrufEndpunkt, auftrag: KiAuftrag = ABRECHNUNG_AUFTRAG): Promise<unknown> {
  if (!endpunkt.apiKey) throw new EndgueltigerFehler("Für diesen KI-Endpunkt ist kein API-Key hinterlegt.");
  // Ohne Wiederholung im SDK: Die Job-Schicht stellt zurück und wiederholt selbst; mit den SDK-Wiederholungen dauerte
  // ein Aufruf bis zu dreimal das Zeitlimit und damit länger als die Sperre des Jobs.
  const client = new Anthropic({ apiKey: endpunkt.apiKey, timeout: ZEITLIMIT_AUSWERTUNG_MS, maxRetries: 0 });
  const modell = endpunkt.modell;
  const ausweichen = MIT_AUSWEICHMODELL.test(modell);
  let antwort: Anthropic.Beta.BetaMessage;
  try {
    antwort = await client.beta.messages.create({
      model: modell,
      max_tokens: 16000,
      ...(ausweichen ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
      output_config: { effort: "medium", format: { type: "json_schema", schema: auftrag.schema as Record<string, unknown> } },
      messages: [{ role: "user", content: [dateiBlock(datei), { type: "text", text: auftrag.anweisung }] }],
    });
  } catch (fehler) {
    throw ordneFehlerEin(fehler);
  }
  if (antwort.stop_reason === "refusal") throw new EndgueltigerFehler("Das Modell hat die Auswertung abgelehnt.");
  if (antwort.stop_reason === "max_tokens") throw new EndgueltigerFehler("Die Antwort des Modells war zu lang.");
  const text = antwort.content.find((b) => b.type === "text");
  if (!text || text.type !== "text") throw new EndgueltigerFehler("Keine Antwort vom Modell erhalten.");
  try {
    return JSON.parse(text.text);
  } catch {
    throw new EndgueltigerFehler("Die Antwort des Modells ist kein gültiges JSON.");
  }
}

/** Kleine echte Anfrage an die Claude API (15 s, ohne Wiederholung). */
export async function testeAnthropic(endpunkt: AufrufEndpunkt): Promise<TestErgebnis> {
  const start = Date.now();
  const fertig = (ok: boolean, meldung: string): TestErgebnis => ({ ok, meldung, dauerMs: Date.now() - start });
  if (!endpunkt.apiKey) return fertig(false, "Kein API-Key hinterlegt.");
  try {
    const client = new Anthropic({ apiKey: endpunkt.apiKey, timeout: ZEITLIMIT_TEST_MS, maxRetries: 0 });
    const antwort = await client.messages.create({
      model: endpunkt.modell,
      max_tokens: 16,
      messages: [{ role: "user", content: "Antworte nur mit dem Wort OK." }],
    });
    const text = antwort.content.find((b) => b.type === "text");
    return fertig(true, `Antwort: „${verdecke(text && text.type === "text" ? text.text : "", endpunkt.apiKey, 40)}“`);
  } catch (fehler) {
    const e = ordneFehlerEin(fehler);
    return fertig(false, verdecke(e.message, endpunkt.apiKey, 200));
  }
}
