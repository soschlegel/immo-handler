// Was „An die KI senden“ von einem Dokument überträgt (Paket „textki“): die Datei, ihr ausgelesener Text (Textebene
// eines PDFs, Klartext) oder der per Texterkennung gelesene Text – je nach Dateityp und danach, ob der KI-Endpunkt
// Dateien lesen kann. Eine Regel für Oberfläche (Hinweis vor dem Senden), Dienst (Ablehnung mit Hinweis) und Job
// (Aufbau der Anfrage), ohne Datenbank.
//
// Grundsätze:
// - Kann der Endpunkt Dateien lesen, geht die Datei (genauer als ein fehleranfälliger Texterkennungs-Text). Der
//   erkannte Text geht dort nicht zusätzlich mit: das Modell liest das Bild selbst, ein zweiter, womöglich falscher
//   Text würde es eher verwirren. PDFs mit Textebene gehen an OpenAI-kompatible Endpunkte wie bisher als Text.
// - Kann er es nicht (OpenAI-kompatibel/lokal ohne Dateien), geht bei Bildern und gescannten PDFs der erkannte Text.
// - TIFF nimmt kein KI-Endpunkt als Datei an: dort geht immer der erkannte Text.
// - Ein Schreiben mit Unterschriftsbild geht nie an eine KI, auch nicht als Text (Paket „unterschrift“): eine Regel für alle Wege.
// - Ist noch kein Text da, aber die Texterkennung möglich oder unterwegs, heißt es „abwarten“ bzw. „starten“.

import { texterkennungMoeglich, type TextQuelle, type TexterkennungStatus } from "./texterkennung";

export type KiGrundlage = "DATEI" | "TEXT" | "TEXTERKENNUNG";

/** Hinweis am Ergebnis, wenn die KI nur den erkannten Text hatte. */
export const HINWEIS_GRUNDLAGE_TEXTERKENNUNG =
  "Grundlage war der per Texterkennung gelesene Text, nicht die Datei – Beträge und Namen bitte am Original prüfen.";

export interface KiDokument {
  mimeTyp: string;
  kategorie: string;
  text: string | null;
  textQuelle: TextQuelle | null;
  ocrStatus: TexterkennungStatus;
  /** Paket „unterschrift“: enthält das Unterschriftsbild eines Eigentümers und geht deshalb nie an eine KI */
  mitUnterschriftsbild: boolean;
}

/** Was der wirksame Endpunkt kann (ohne Adresse und Key). */
export interface KiEndpunktFaehigkeit {
  art: "ANTHROPIC" | "OPENAI_KOMPATIBEL";
  kannDateien: boolean;
}

export type KiPlan =
  | { ok: true; grundlage: KiGrundlage }
  | { ok: false; grund: "unterschrift" | "typ" | "warten" | "starten" | "gescheitert" | "nicht-verfuegbar" | "kein-text"; meldung: string };

const DATEI_TYPEN = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
const KI_TYPEN = [...DATEI_TYPEN, "image/tiff", "text/plain"];

export const MELDUNG_KI_UNTERSCHRIFT = "Dieses Schreiben enthält das Unterschriftsbild eines Eigentümers und geht deshalb nie an eine KI.";
export const MELDUNG_TYP = "Dieser Dateityp kann nicht ausgewertet werden.";

function hatText(d: KiDokument): boolean {
  return !!d.text?.trim();
}

/** Ohne Text: warum, und was zu tun ist. */
function ohneText(d: KiDokument, dateiHinweis: string): KiPlan {
  switch (d.ocrStatus) {
    case "AUSSTEHEND":
    case "LAEUFT":
      return {
        ok: false,
        grund: "warten",
        meldung: `${dateiHinweis} Die Texterkennung läuft noch – bitte abwarten, bis der Text erkannt ist, und dann senden.`,
      };
    case "FEHLER":
      return {
        ok: false,
        grund: "gescheitert",
        meldung: `${dateiHinweis} Die Texterkennung ist gescheitert – unter „Ausgelesener Text“ erneut starten und danach senden.`,
      };
    case "NICHT_VERFUEGBAR":
      return { ok: false, grund: "nicht-verfuegbar", meldung: `${dateiHinweis} Auf diesem Server gibt es keine Texterkennung.` };
    case "FERTIG":
      return { ok: false, grund: "kein-text", meldung: `${dateiHinweis} Die Texterkennung hat darin keinen Text gefunden.` };
    case "KEINE":
      if (texterkennungMoeglich(d.mimeTyp, d.kategorie)) {
        return {
          ok: false,
          grund: "starten",
          meldung: `${dateiHinweis} Es liegt noch kein erkannter Text vor – erst die Texterkennung abwarten (startet kurz nach dem Hochladen von selbst) oder unter „Ausgelesener Text“ starten.`,
        };
      }
      return { ok: false, grund: "kein-text", meldung: `${dateiHinweis} Das Dokument hat keinen auslesbaren Text.` };
  }
}

/**
 * Plan für ein Dokument und den wirksamen Endpunkt. Die Claude API bekommt PDFs und Bilder immer als Datei;
 * OpenAI-kompatible Endpunkte PDFs mit Textebene als Text, sonst die Datei, wenn sie Dateien lesen können. Ist der
 * Text eines PDFs noch nicht ausgelesen (Job „Text auslesen“ steht aus), liest ihn die Auswertung selbst – dann gilt
 * das PDF als „Text“, nicht als abgelehnt.
 */
export function planeKiSenden(d: KiDokument, e: KiEndpunktFaehigkeit): KiPlan {
  if (d.mitUnterschriftsbild) return { ok: false, grund: "unterschrift", meldung: MELDUNG_KI_UNTERSCHRIFT };
  const kannDateien = e.art === "ANTHROPIC" || e.kannDateien;
  if (!KI_TYPEN.includes(d.mimeTyp)) return { ok: false, grund: "typ", meldung: MELDUNG_TYP };
  if (d.mimeTyp === "text/plain") return { ok: true, grundlage: "TEXT" };
  const ocrText = hatText(d) && d.textQuelle === "TEXTERKENNUNG";
  if (d.mimeTyp === "image/tiff") {
    if (ocrText) return { ok: true, grundlage: "TEXTERKENNUNG" };
    return ohneText(d, "TIFF-Dateien nehmen KI-Endpunkte nicht als Datei an; gesendet wird der erkannte Text.");
  }
  if (e.art === "ANTHROPIC") return { ok: true, grundlage: "DATEI" };
  if (kannDateien) {
    // PDFs mit Textebene gehen als Text (bisheriges Verhalten), gescannte PDFs und Bilder als Datei.
    if (d.mimeTyp === "application/pdf" && hatText(d) && !ocrText) return { ok: true, grundlage: "TEXT" };
    return { ok: true, grundlage: "DATEI" };
  }
  if (ocrText) return { ok: true, grundlage: "TEXTERKENNUNG" };
  if (d.mimeTyp === "application/pdf") {
    if (hatText(d)) return { ok: true, grundlage: "TEXT" };
    // Text noch nicht ausgelesen: der Job liest ihn selbst (bisheriges Verhalten).
    if (d.ocrStatus === "KEINE") return { ok: true, grundlage: "TEXT" };
    return ohneText(d, "Dieser KI-Endpunkt kann keine Dateien lesen.");
  }
  return ohneText(d, "Dieser KI-Endpunkt kann keine Dateien lesen.");
}

/** Satz vor dem Senden: was genau an den Auswerter geht. */
export function kiSendenSatz(plan: KiPlan, auswerter: string | null): string {
  const an = auswerter ? ` an ${auswerter}` : "";
  if (!plan.ok && plan.grund === "unterschrift") return "Gesendet wird nichts.";
  if (!plan.ok) return `Gesendet wird nur dieses Dokument${an}; das Ergebnis ist ein Vorschlag.`;
  switch (plan.grundlage) {
    case "DATEI":
      return `Gesendet wird nur dieses Dokument als Datei${an}; das Ergebnis ist ein Vorschlag.`;
    case "TEXT":
      return `Gesendet wird nur der ausgelesene Text dieses Dokuments${an}; das Ergebnis ist ein Vorschlag.`;
    case "TEXTERKENNUNG":
      return `Gesendet wird nur der per Texterkennung gelesene Text dieses Dokuments${an} (nicht die Datei) – er kann Fehler enthalten, besonders bei Zahlen und Umlauten. Das Ergebnis ist ein Vorschlag.`;
  }
}
