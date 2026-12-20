// Texterkennung (OCR) für Dokumente ohne Textebene (Paket „ocr“): reine Regeln ohne Datenbank und Programme.
// Wann ein Dokument geeignet ist, wann der ausgelesene Text als „nahezu leer“ gilt, wie Ergebnis und Stand
// beschrieben werden. Die Ausführung steht in src/server/texterkennung/, der Job in src/server/jobs/arten/.

/** Dateitypen, aus denen die Texterkennung Text gewinnen kann (die Positivliste des Uploads ohne Klartext). */
export const OCR_TYPEN = ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/tiff"] as const;

/**
 * Kategorien ohne Texterkennung: Fotos (Räume, Ansichten fürs Exposé) und erzeugte Exposés. Ein abfotografierter
 * Brief gehört in eine andere Kategorie (z. B. Korrespondenz).
 */
export const OCR_OHNE_KATEGORIEN = ["FOTO", "EXPOSE"] as const;

/** Unter so vielen Zeichen (ohne Leerraum) je Seite gilt ein ausgelesener PDF-Text als „nahezu leer“. */
export const ZEICHEN_JE_SEITE_MINDESTENS = 30;

/** Bilder: längste Kante mindestens (kleinere sind Logos, Symbole, Vorschaubilder) und höchstens so viele Pixel. */
export const BILD_KANTE_MINDESTENS = 600;
export const BILD_PIXEL_HOECHSTENS = 60_000_000;

export type TexterkennungStatus = "KEINE" | "AUSSTEHEND" | "LAEUFT" | "FERTIG" | "FEHLER" | "NICHT_VERFUEGBAR";
export type TextQuelle = "AUSZUG" | "TEXTERKENNUNG";

/** Hinweis an jedem per Texterkennung gewonnenen Text (Oberfläche und Schnittstellen). */
export const HINWEIS_TEXTERKENNUNG = "Text per Texterkennung – kann Fehler enthalten, besonders bei Zahlen und Umlauten.";

/**
 * Bekommt ein neues Dokument den Job „Text auslesen“? PDFs und Klartext (Textebene) sowie Bilder (danach entscheidet
 * der Job, ob die Texterkennung folgt).
 */
export function textJobNoetig(mimeTyp: string): boolean {
  return mimeTyp === "application/pdf" || mimeTyp === "text/plain" || mimeTyp.startsWith("image/");
}

/** Kann dieses Dokument (Typ und Kategorie) überhaupt per Texterkennung gelesen werden? */
export function texterkennungMoeglich(mimeTyp: string, kategorie: string): boolean {
  return (OCR_TYPEN as readonly string[]).includes(mimeTyp) && !(OCR_OHNE_KATEGORIEN as readonly string[]).includes(kategorie);
}

/** Zeichen ohne Leerraum. */
function zeichen(text: string | null | undefined): number {
  return (text ?? "").replace(/\s+/g, "").length;
}

/**
 * Braucht das Dokument nach dem Auszug eine Texterkennung? Bilder immer (sie haben keine Textebene), PDFs, wenn der
 * Text nahezu leer ist: weniger als ZEICHEN_JE_SEITE_MINDESTENS Zeichen je Seite (gescannte PDFs tragen oft nur eine
 * Seitenzahl oder einen Stempel des Scanners als Text). Ohne Seitenzahl zählt eine Seite.
 */
export function brauchtTexterkennung(p: { mimeTyp: string; kategorie: string; text: string | null; seiten?: number | null }): boolean {
  if (!texterkennungMoeglich(p.mimeTyp, p.kategorie)) return false;
  if (p.mimeTyp.startsWith("image/")) return true;
  const seiten = Math.max(1, p.seiten ?? 1);
  return zeichen(p.text) < ZEICHEN_JE_SEITE_MINDESTENS * seiten;
}

/**
 * Hat die Texterkennung etwas Brauchbares gefunden? Mindestens drei „Wörter“ mit drei oder mehr Buchstaben bzw.
 * Ziffern – sonst sind es Störungen (Ränder, Logos, Muster), die die Suche nur verschmutzen würden.
 */
export function brauchbarerText(text: string): boolean {
  const woerter = text.match(/[\p{L}\p{N}]{3,}/gu) ?? [];
  return woerter.length >= 3;
}

/** Text des Ergebnisses für Oberfläche und Schnittstellen, z. B. „3 Seiten erkannt“ oder „nur die ersten 20 von 57 Seiten“. */
export function seitenText(seiten: number | null, gesamt: number | null): string | null {
  if (seiten === null) return null;
  if (gesamt !== null && seiten < gesamt) return `nur die ersten ${seiten} von ${gesamt} Seiten`;
  return seiten === 1 ? "1 Seite" : `${seiten} Seiten`;
}

export const OCR_STATUS_TEXT: Record<TexterkennungStatus, string> = {
  KEINE: "keine Texterkennung",
  AUSSTEHEND: "Texterkennung geplant",
  LAEUFT: "Texterkennung läuft",
  FERTIG: "Texterkennung fertig",
  FEHLER: "Texterkennung gescheitert",
  NICHT_VERFUEGBAR: "Texterkennung nicht verfügbar",
};

/** Kann die Texterkennung für dieses Dokument (erneut) gestartet werden? Nicht, solange sie geplant ist oder läuft. */
export function texterkennungStartbar(status: TexterkennungStatus): boolean {
  return status !== "AUSSTEHEND" && status !== "LAEUFT";
}

/** Gekürzte Fehlermeldung (Ausgabe der Programme kann lang sein und Pfade enthalten). */
export function kuerzeMeldung(meldung: string, laenge = 500): string {
  const eine = meldung.replace(/\s+/g, " ").trim();
  return eine.length > laenge ? `${eine.slice(0, laenge - 1)}…` : eine;
}
