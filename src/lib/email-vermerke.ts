// Vermerke zu Anhängen an einer E-Mail (Feld `uebersprungeneAnhaenge`): was nicht als eigenes Dokument abgelegt
// wurde und warum. Ältere Einträge haben nur { name, grund } und gelten als „fehler“. Reine Funktionen.

export const VERMERK_ARTEN = [
  /** nicht abgelegt: zu groß, leer, Dateityp nicht erlaubt … */
  "fehler",
  /** eingebettetes Bild (Signatur, Logo, Symbol) nicht abgelegt */
  "eingebettet",
  /** Inhalt liegt am selben Ort schon als Dokument: kein zweites Dokument, Verweis auf das vorhandene */
  "vorhanden",
  /** als Dokument abgelegt, derselbe Inhalt liegt aber auch an einem anderen Ort */
  "auch-anderswo",
  /** nachträglich durch die Bereinigung entfernt (ggf. mit Verweis auf das behaltene Dokument) */
  "bereinigt",
] as const;

export type VermerkArt = (typeof VERMERK_ARTEN)[number];

export interface AnhangVermerk {
  name: string;
  grund: string;
  art: VermerkArt;
  /** vorhandenes bzw. behaltenes Dokument (ohne Fremdschlüssel: kann inzwischen gelöscht sein) */
  dokumentId: string | null;
}

/** Liest das gespeicherte JSON; Unlesbares fällt weg. */
export function leseVermerke(wert: unknown): AnhangVermerk[] {
  if (!Array.isArray(wert)) return [];
  const ergebnis: AnhangVermerk[] = [];
  for (const x of wert) {
    if (typeof x?.name !== "string" || typeof x?.grund !== "string") continue;
    const art = (VERMERK_ARTEN as readonly string[]).includes(x.art) ? (x.art as VermerkArt) : "fehler";
    ergebnis.push({ name: x.name, grund: x.grund, art, dokumentId: typeof x.dokumentId === "string" ? x.dokumentId : null });
  }
  return ergebnis;
}

/**
 * Feste Texte der Vermerke mit Verweis (Paket „sicher“): ohne Titel des verwiesenen Dokuments. Den Titel holt die
 * Anzeige aus dem Verweis, und nur, wenn das Dokument im Bereich des Lesers liegt (Regel „Verweise nur im Bereich“).
 */
export const VERMERK_TEXT = {
  vorhanden: "schon vorhanden",
  bildVorhanden: "gleiches Bild schon vorhanden (z. B. Signatur oder zitiertes Bild)",
  auchAnderswo: "Inhalt auch an anderem Ort vorhanden",
  bereinigtDoppelt: "nachträglich entfernt: doppelt, gleicher Inhalt wie das behaltene Dokument",
} as const;

/**
 * Ältere Vermerke nannten den Titel des verwiesenen Dokuments im Text („schon vorhanden als „…““). Für Leser mit
 * eingeschränkter Sicht wird der Text auf den festen Text ohne Titel zurückgeführt; anhand des Anfangs, nicht durch
 * Ausschneiden des Titels (ein Titel kann selbst Anführungszeichen enthalten).
 */
export function vermerkGrundOhneTitel(grund: string): string {
  if (!grund.includes("„")) return grund;
  if (grund.startsWith("gleiches Bild schon vorhanden")) return VERMERK_TEXT.bildVorhanden;
  if (grund.startsWith("schon vorhanden")) return VERMERK_TEXT.vorhanden;
  if (grund.startsWith("Inhalt auch an anderem Ort vorhanden")) return VERMERK_TEXT.auchAnderswo;
  if (grund.startsWith("nachträglich entfernt: doppelt")) return VERMERK_TEXT.bereinigtDoppelt;
  // Unbekannter Text mit Anführungszeichen: lieber ohne den Teil ab dem ersten Anführungszeichen.
  return grund.slice(0, grund.indexOf("„")).replace(/[\s(:,]+$/u, "");
}

/** Zum Speichern: ohne leere Felder. */
export function vermerkeAlsJson(liste: AnhangVermerk[]): Record<string, string>[] {
  return liste.map((v) => ({ name: v.name, grund: v.grund, art: v.art, ...(v.dokumentId ? { dokumentId: v.dokumentId } : {}) }));
}
