// Dateitypen der Dokumente, wie Oberfläche und Auslieferung sie behandeln (ohne Server-Abhängigkeiten, auch für
// Client-Komponenten). Die Positivliste des Uploads steht in src/server/speicher.ts.

/** Typen, die Browser selbst anzeigen (inline). TIFF gehört nicht dazu: dafür gibt es eine gewandelte Vorschau. */
export const IM_BROWSER_ANZEIGBAR = ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const;

export function imBrowserAnzeigbar(mimeTyp: string): boolean {
  return (IM_BROWSER_ANZEIGBAR as readonly string[]).includes(mimeTyp);
}

/** TIFF (typisch für Scanner, auch mehrseitig). */
export function istTiff(mimeTyp: string): boolean {
  return mimeTyp === "image/tiff";
}

/** Dateiendungen für das `accept` der Upload-Felder (Dokumente, Eingang). */
export const UPLOAD_ACCEPT =
  ".pdf,.jpg,.jpeg,.png,.webp,.tif,.tiff,.txt,application/pdf,image/jpeg,image/png,image/webp,image/tiff,text/plain";
