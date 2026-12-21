// Gekapselter Aufruf der KI für die Auswertung: zwei Anbieter (Claude API, OpenAI-kompatibel) hinter
// derselben Schnittstelle. Welcher Endpunkt gilt, bestimmt allein `wirksamerEndpunkt()`.
// Tests ersetzen den Aufruf über `setzeKiAufruf`. Der API-Key bleibt im Server-Prozess: er wird weder
// protokolliert noch an den Browser gegeben.

import { anthropicAufruf, testeAnthropic } from "./anthropic";
import { auswerterText, type AufrufEndpunkt, type WirksamerEndpunkt } from "./endpunkt";
import { openAiAufruf, testeOpenAi, type TestErgebnis } from "./openai";
import type { KiAufruf } from "./typen";
import { wirksamerEndpunkt } from "./wirksam";

export type { KiAufruf, KiDatei } from "./typen";
export { STANDARD_MODELL } from "./endpunkt";

let ersatz: KiAufruf | null = null;

/** Nur für Tests: ersetzt den Aufruf (null stellt den echten wieder her). */
export function setzeKiAufruf(aufruf: KiAufruf | null): void {
  ersatz = aufruf;
}

/** Nur für Tests: true, wenn der Aufruf ersetzt ist. */
export function kiAufrufErsetzt(): boolean {
  return ersatz !== null;
}

/** true, wenn eine KI wirksam eingerichtet ist (aktiver Endpunkt oder Rückfall aus der Umgebung). */
export async function kiVerfuegbar(): Promise<boolean> {
  return ersatz !== null || (await wirksamerEndpunkt()).quelle !== "keine";
}

/** Für die Oberfläche: verfügbar und wer auswertet (Name und Modell, ohne Adresse und Key). */
export async function kiAnzeige(): Promise<{ verfuegbar: boolean; auswerter: string | null; wirksam: WirksamerEndpunkt }> {
  const w = await wirksamerEndpunkt();
  return { verfuegbar: ersatz !== null || w.quelle !== "keine", auswerter: auswerterText(w), wirksam: w };
}

const echterAufruf: KiAufruf = (datei, endpunkt, auftrag) =>
  endpunkt.art === "ANTHROPIC" ? anthropicAufruf(datei, endpunkt, auftrag) : openAiAufruf(datei, endpunkt, auftrag);

export function kiAufruf(): KiAufruf {
  return ersatz ?? echterAufruf;
}

/** Verbindungstest gegen einen Endpunkt (kleine echte Anfrage). */
export function testeVerbindung(endpunkt: AufrufEndpunkt): Promise<TestErgebnis> {
  return endpunkt.art === "ANTHROPIC" ? testeAnthropic(endpunkt) : testeOpenAi(endpunkt);
}
