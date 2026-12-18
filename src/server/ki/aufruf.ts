// Gekapselter Aufruf der Claude API für die KI-Auswertung. Tests ersetzen ihn über `setzeKiAufruf`.
// Der API-Schlüssel bleibt im Server-Prozess: er wird weder protokolliert noch an den Browser gegeben.

import Anthropic from "@anthropic-ai/sdk";
import { EndgueltigerFehler } from "@/server/jobs/registry";
import { KI_ANWEISUNG, KI_JSON_SCHEMA } from "./ergebnis";

export interface KiDatei {
  inhalt: Buffer;
  mimeTyp: string;
}

/** Schickt die Datei an das Modell und gibt die rohe, noch ungeprüfte JSON-Antwort zurück. */
export type KiAufruf = (datei: KiDatei) => Promise<unknown>;

export const STANDARD_MODELL = "claude-opus-5-5";

/** Für diese Modelle schaltet die API bei einer Ablehnung serverseitig auf ein Ausweichmodell um. */
const MIT_AUSWEICHMODELL = /^claude-(opus-5|fable-5|sonnet-5-5)/;

let ersatz: KiAufruf | null = null;

/** Nur für Tests: ersetzt den Aufruf (null stellt den echten wieder her). */
export function setzeKiAufruf(aufruf: KiAufruf | null): void {
  ersatz = aufruf;
}

/** true, wenn die KI-Auswertung eingerichtet ist (`ANTHROPIC_API_KEY` gesetzt). */
export function kiVerfuegbar(): boolean {
  return ersatz !== null || Boolean(process.env.ANTHROPIC_API_KEY);
}

export function kiModell(): string {
  return process.env.ANTHROPIC_MODEL?.trim() || STANDARD_MODELL;
}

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
    default:
      throw new EndgueltigerFehler("Dieser Dateityp kann nicht ausgewertet werden.");
  }
}

const claudeAufruf: KiAufruf = async (datei) => {
  if (!process.env.ANTHROPIC_API_KEY) throw new EndgueltigerFehler("Die KI-Auswertung ist nicht eingerichtet.");
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const modell = kiModell();
  const ausweichen = MIT_AUSWEICHMODELL.test(modell);
  let antwort: Anthropic.Beta.BetaMessage;
  try {
    antwort = await client.beta.messages.create({
      model: modell,
      max_tokens: 16000,
      ...(ausweichen ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
      output_config: { effort: "medium", format: { type: "json_schema", schema: KI_JSON_SCHEMA } },
      messages: [{ role: "user", content: [dateiBlock(datei), { type: "text", text: KI_ANWEISUNG }] }],
    });
  } catch (fehler) {
    // Anfrage oder Zugang ungültig: Wiederholen hilft nicht. Überlast, Netz, 5xx: erneut versuchen.
    if (
      fehler instanceof Anthropic.AuthenticationError ||
      fehler instanceof Anthropic.PermissionDeniedError ||
      fehler instanceof Anthropic.BadRequestError ||
      fehler instanceof Anthropic.NotFoundError
    ) {
      throw new EndgueltigerFehler(`Claude API lehnt die Anfrage ab (${fehler.status}).`);
    }
    if (fehler instanceof Anthropic.APIError) throw new Error(`Claude API nicht erreichbar (${fehler.status ?? "Netz"}).`);
    throw fehler;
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
};

export function kiAufruf(): KiAufruf {
  return ersatz ?? claudeAufruf;
}
