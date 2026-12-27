// „Teilen“ in der Dateiansicht (Paket „dateiansicht“): eine Datei der App über das Teilen-Menü des Geräts an ein anderes Programm geben
// (Web Share API mit Datei). Ohne eigene Browser-Zugriffe, damit die Regeln testbar sind; der Knopf steht in
// src/components/datei/teilen-knopf.tsx.

import { ansichtZu } from "./datei-ansicht";

/** Teil von `navigator`, den das Teilen braucht; ältere Browser und Seiten ohne https kennen beides nicht. */
export interface TeilenApi {
  canShare?: (daten: { files: File[] }) => boolean;
  share?: (daten: { files: File[] }) => Promise<void>;
}

/** Chromium lehnt mehr als 50 MB je Teilen ab; so viel passt auch in den Speicher eines Handys. */
export const TEILEN_MAX_BYTES = 50 * 1024 * 1024;

export const TEILEN_ZU_GROSS = "Die Datei ist zum Teilen zu groß (höchstens 50 MB). Bitte laden Sie sie herunter.";
export const TEILEN_NICHT_GELADEN = "Die Datei konnte nicht geladen werden. Bitte versuchen Sie es noch einmal.";
export const TEILEN_GESCHEITERT = "Das Teilen hat nicht geklappt. Bitte laden Sie die Datei herunter.";

/** Nimmt dieser Browser Dateien dieses Typs zum Teilen an? Gefragt wird mit einer leeren Datei, ohne Abruf. */
export function kannTeilen(api: TeilenApi, datei: { dateiname: string; mimeTyp: string }): boolean {
  if (typeof api.canShare !== "function" || typeof api.share !== "function") return false;
  try {
    return api.canShare({ files: [new File([], datei.dateiname, { type: datei.mimeTyp })] });
  } catch {
    return false;
  }
}

/** Lädt die Datei zum Teilen (ein Abruf). Nur Adressen aus der Tabelle der Datei-Arten, keine Weiterleitung, mit Obergrenze. */
export async function ladeZumTeilen(
  abruf: typeof fetch,
  { adresse, dateiname, mimeTyp }: { adresse: string; dateiname: string; mimeTyp: string },
): Promise<{ ok: true; datei: File } | { ok: false; meldung: string }> {
  if (!ansichtZu(adresse)) return { ok: false, meldung: TEILEN_NICHT_GELADEN };
  try {
    const antwort = await abruf(adresse, { redirect: "error" });
    if (!antwort.ok) return { ok: false, meldung: TEILEN_NICHT_GELADEN };
    if (Number(antwort.headers.get("Content-Length") ?? 0) > TEILEN_MAX_BYTES) {
      await antwort.body?.cancel();
      return { ok: false, meldung: TEILEN_ZU_GROSS };
    }
    const inhalt = await antwort.blob();
    if (inhalt.size > TEILEN_MAX_BYTES) return { ok: false, meldung: TEILEN_ZU_GROSS };
    return { ok: true, datei: new File([inhalt], dateiname, { type: mimeTyp }) };
  } catch {
    return { ok: false, meldung: TEILEN_NICHT_GELADEN };
  }
}

/**
 * Öffnet das Teilen-Menü. `erledigt` gilt auch für den Abbruch durch den Menschen. `nochmal`: Der Browser verlangt einen frischen Klick,
 * weil das Laden zu lange gedauert hat; die geladene Datei bleibt dafür liegen, ein zweiter Abruf ist nicht nötig.
 */
export async function teile(api: TeilenApi, datei: File): Promise<"erledigt" | "nochmal" | "gescheitert"> {
  try {
    if (!api.share) return "gescheitert";
    await api.share({ files: [datei] });
    return "erledigt";
  } catch (fehler) {
    const name = (fehler as { name?: string } | null)?.name;
    return name === "AbortError" ? "erledigt" : name === "NotAllowedError" ? "nochmal" : "gescheitert";
  }
}
