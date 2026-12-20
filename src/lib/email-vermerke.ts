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

/** Zum Speichern: ohne leere Felder. */
export function vermerkeAlsJson(liste: AnhangVermerk[]): Record<string, string>[] {
  return liste.map((v) => ({ name: v.name, grund: v.grund, art: v.art, ...(v.dokumentId ? { dokumentId: v.dokumentId } : {}) }));
}
