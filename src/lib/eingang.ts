// Eingang (Paket „App-Installation“): Grenzen und Meldungen. Reine Werte und Funktionen.

/** Höchstens so viele Dateien je Teilen bzw. Hochladen in den Eingang. */
export const MAX_DATEIEN_JE_TEILEN = 10;
/** Höchstens so viele offene Einträge je Nutzer. */
export const MAX_OFFENE_EINTRAEGE = 50;
/** Einträge, die älter sind, räumt der Job „Eingang aufräumen“ weg. */
export const AUFBEWAHRUNG_TAGE = 30;
/**
 * Höchstgröße des ganzen Formulars beim Teilen (alle Dateien zusammen plus Rahmen). Jede einzelne Datei darf
 * wie beim Upload höchstens 25 MB groß sein; zusammen 60 MB, damit der Server nie mehr im Speicher hält.
 */
export const MAX_TEILEN_BYTES = 60 * 1024 * 1024;
/** Mitgeschickter Titel und Text werden gekürzt gespeichert. */
export const MAX_TITEL = 200;
export const MAX_TEXT = 2000;

/** Antwort von /api/teilen an die Seite /eingang (Abfrageteil `status`). */
export const TEILEN_STATUS = {
  ok: { ton: "erfolg", text: "Im Eingang abgelegt." },
  teilweise: { ton: "hinweis", text: "Nicht alle Dateien wurden angenommen." },
  abgelehnt: {
    ton: "fehler",
    text: "Keine der Dateien wurde angenommen. Erlaubt sind PDF, JPEG, PNG, WebP, TIFF und Text bis 25 MB je Datei.",
  },
  leer: { ton: "hinweis", text: "Es kam keine Datei an. In den Eingang lassen sich nur Dateien legen, kein Text allein." },
  anzahl: { ton: "fehler", text: `Höchstens ${MAX_DATEIEN_JE_TEILEN} Dateien auf einmal. Bitte in mehreren Schritten teilen.` },
  voll: {
    ton: "fehler",
    text: `Im Eingang liegen schon zu viele Einträge (höchstens ${MAX_OFFENE_EINTRAEGE}). Bitte erst zuordnen oder verwerfen.`,
  },
  "zu-gross": { ton: "fehler", text: "Das Geteilte ist zusammen größer als 60 MB und wurde nicht angenommen." },
  ungueltig: { ton: "fehler", text: "Das Geteilte war unvollständig oder unlesbar und wurde nicht angenommen." },
  zusammen: {
    ton: "fehler",
    text: "Die Fotos ließen sich nicht zu einem PDF zusammenfügen; es wurde nichts abgelegt. Möglich sind 2 bis 30 Fotos (JPEG, PNG, WebP), zusammen höchstens 25 MB.",
  },
  besetzt: { ton: "fehler", text: "Gerade werden schon andere Fotos zusammengefügt; es wurde nichts abgelegt. Bitte gleich noch einmal versuchen." },
  fehler: { ton: "fehler", text: "Beim Annehmen ist ein Fehler aufgetreten. Bitte noch einmal versuchen." },
} as const;

export type TeilenStatus = keyof typeof TEILEN_STATUS;

export function istTeilenStatus(wert: unknown): wert is TeilenStatus {
  return typeof wert === "string" && Object.hasOwn(TEILEN_STATUS, wert);
}

const ENDUNG: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/tiff": "tif",
  "text/plain": "txt",
};

/** Name für geteilte Dateien ohne Namen (manche Apps schicken keinen): „geteilt-1.pdf“. */
export function ersatzName(mimeTyp: string | null, index: number): string {
  const endung = mimeTyp ? ENDUNG[mimeTyp] : undefined;
  return `geteilt-${index + 1}${endung ? `.${endung}` : ""}`;
}

/** Textauszug gibt es für PDF und Text; Bilder haben keinen. */
export function textLesbar(mimeTyp: string): boolean {
  return mimeTyp === "application/pdf" || mimeTyp === "text/plain";
}

/** Text kürzen und Zeilenenden vereinheitlichen; leer → null. */
export function kuerze(wert: unknown, max: number): string | null {
  if (typeof wert !== "string") return null;
  const t = wert.replace(/\r\n?/g, "\n").replace(/\u0000/g, "").trim().slice(0, max);
  return t || null;
}
