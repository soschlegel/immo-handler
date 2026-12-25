// Mehrere Fotos → ein Dokument (Paket „fotos“): reine Regeln für Oberfläche und Server.
//
// Auswahl für EIN Dokument:
// - eine Datei                       → bleibt eine Datei; ein einzelnes Foto bleibt ein Bild, neu kodiert (src/server/bild-neu.ts)
// - mehrere Fotos (JPEG, PNG, WebP)  → ein PDF, je Foto eine Seite in der gewählten Reihenfolge
// - Foto und PDF gemischt, mehrere PDFs, TIFF oder Text dabei → Ablehnung mit Meldung. Bewusst kein Zusammenfügen:
//   Verschlüsselte PDFs ließen sich nicht übernehmen, digitale Unterschriften gingen verloren, und die Texterkennung
//   liest ein PDF nur ohne Textebene – die Fotoseiten hinter einem Text-PDF blieben für die Suche unsichtbar.
// - höchstens MAX_FOTOS Fotos und zusammen höchstens MAX_FOTOS_EINGABE; darüber eine Meldung, nichts fällt weg.
//
// Seite: A4, hoch oder quer nach dem (aufrecht gedrehten) Bild, Rand 10 mm, Bild eingepasst und mittig.
//   4000 × 3000 px (quer) → 842 × 595 pt, Bild 718 × 539 pt      3000 × 4000 px (hoch) → 595 × 842 pt, Bild 539 × 718 pt
//   2000 × 2000 px → hoch      200 × 100 px → nur auf 144 × 72 pt vergrößert (nie gröber als 100 dpi)
//
// Auflösung: längste Kante FOTO_KANTE = 2200 px. Die nutzbare Länge der Seite sind 277 mm (10,9 Zoll), das ergibt rund
// 200 dpi – 10-Punkt-Schrift hat dann etwa 28 px Höhe, genug für Auge und Texterkennung (die ab etwa 20 px sicher
// liest). JPEG-Qualität 78: an Schriftkanten kaum sichtbar, je Seite meist 0,3 bis 0,9 MB; zehn Handyfotos (40 MB)
// werden so zu etwa 3 bis 9 MB. 30 Seiten bleiben damit unter der Dokumentgrenze von 25 MB.

export const MAX_FOTOS = 30;
/** Grenze eines Dokuments und aller Fotos eines Dokuments zusammen (wie `MAX_GROESSE` in src/server/speicher.ts). */
export const MAX_FOTOS_EINGABE = 25 * 1024 * 1024;
/**
 * Fotos, die schon im Eingang liegen, gehen nicht durch eine Anfrage: Dort dürfen die Originale zusammen 100 MB groß
 * sein (zehn geteilte Handyfotos sind rund 40 MB). Das fertige PDF bleibt überall unter 25 MB.
 */
export const MAX_FOTOS_EINGANG = 100 * 1024 * 1024;
export const FOTO_KANTE = 2200;
export const FOTO_QUALITAET = 78;

/** Bildtypen, die sich zusammenfügen lassen (HEIC nimmt die App nirgends an). */
export const FOTO_TYPEN = ["image/jpeg", "image/png", "image/webp"] as const;
export const FOTO_ACCEPT = ".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp";

/** Maße in PDF-Punkten (1/72 Zoll). */
export const A4 = { kurz: 595.28, lang: 841.89 };
/** 10 mm */
export const SEITENRAND = 28.35;
/** Kleine Bilder werden höchstens so weit vergrößert (Bildpunkte je Zoll). */
export const DPI_MINDESTENS = 100;

export interface Flaeche {
  breite: number;
  hoehe: number;
}

/** A4 hoch oder quer, je nach Bild; quadratisch → hoch. */
export function seitenFormat(bild: Flaeche): Flaeche {
  return bild.breite > bild.hoehe ? { breite: A4.lang, hoehe: A4.kurz } : { breite: A4.kurz, hoehe: A4.lang };
}

/** Lage des Bilds (Pixel) auf der Seite (Punkte, Ursprung unten links): eingepasst mit Rand, mittig, unverzerrt. */
export function einpassen(bild: Flaeche, seite: Flaeche = seitenFormat(bild), rand = SEITENRAND): Flaeche & { x: number; y: number } {
  const massstab = Math.min((seite.breite - 2 * rand) / bild.breite, (seite.hoehe - 2 * rand) / bild.hoehe, 72 / DPI_MINDESTENS);
  const breite = bild.breite * massstab;
  const hoehe = bild.hoehe * massstab;
  return { breite, hoehe, x: (seite.breite - breite) / 2, y: (seite.hoehe - hoehe) / 2 };
}

/** Eintrag an der Stelle `von` an die Stelle `nach` (0-basiert); außerhalb der Liste bleibt alles, wie es ist. */
export function verschiebe<T>(liste: readonly T[], von: number, nach: number): T[] {
  const neu = [...liste];
  if (von < 0 || nach < 0 || von >= neu.length || nach >= neu.length || von === nach) return neu;
  const [eintrag] = neu.splice(von, 1);
  neu.splice(nach, 0, eintrag);
  return neu;
}

export interface AuswahlDatei {
  name: string;
  /** gemeldeter Typ des Browsers; leer → nach der Endung. Maßgeblich prüft der Server am Inhalt. */
  typ: string;
  groesse: number;
}

/** Ist das (nach Typ bzw. Endung) ein Foto, das sich zusammenfügen lässt? */
export function istFoto(d: Pick<AuswahlDatei, "name" | "typ">): boolean {
  if (d.typ) return (FOTO_TYPEN as readonly string[]).includes(d.typ.toLowerCase());
  return /\.(jpe?g|png|webp)$/i.test(d.name);
}

export const MELDUNG_GEMISCHT =
  "Ein Dokument ist entweder eine einzelne Datei (z. B. ein PDF) oder besteht aus mehreren Fotos (JPEG, PNG, WebP). PDFs und andere Dateien bitte einzeln hochladen.";
export const MELDUNG_ZU_VIELE = `Höchstens ${MAX_FOTOS} Fotos je Dokument. Bitte auf mehrere Dokumente aufteilen.`;
export const MELDUNG_DATEI_ZU_GROSS = "Die Datei ist größer als 25 MB.";

export function meldungFotosZuGross(bytes: number, max = MAX_FOTOS_EINGABE): string {
  const mb = (bytes / 1024 / 1024).toLocaleString("de-DE", { maximumFractionDigits: 1 });
  return `Die Fotos sind zusammen ${mb} MB groß (höchstens ${max / 1024 / 1024} MB). Bitte auf mehrere Dokumente aufteilen oder verkleinern.`;
}

export type AuswahlArt = { art: "leer" } | { art: "einzeln" } | { art: "fotos"; seiten: number } | { art: "fehler"; meldung: string };

/** Was entsteht aus dieser Auswahl für ein Dokument (Regeln im Dateikopf)? */
export function pruefeAuswahl(dateien: readonly AuswahlDatei[]): AuswahlArt {
  if (dateien.length === 0) return { art: "leer" };
  const summe = dateien.reduce((s, d) => s + d.groesse, 0);
  if (dateien.length === 1) return summe > MAX_FOTOS_EINGABE ? { art: "fehler", meldung: MELDUNG_DATEI_ZU_GROSS } : { art: "einzeln" };
  if (!dateien.every(istFoto)) return { art: "fehler", meldung: MELDUNG_GEMISCHT };
  if (dateien.length > MAX_FOTOS) return { art: "fehler", meldung: MELDUNG_ZU_VIELE };
  if (summe > MAX_FOTOS_EINGABE) return { art: "fehler", meldung: meldungFotosZuGross(summe) };
  return { art: "fotos", seiten: dateien.length };
}

/** „3 Fotos werden zu einem PDF mit 3 Seiten.“ */
export function ergebnisText(seiten: number): string {
  return `${seiten} Fotos werden zu einem PDF mit ${seiten} Seiten.`;
}

/** Dateiname des PDFs: aus dem Titel, sonst „Fotos vom 24.12.2026“; ohne Zeichen, die Dateisysteme nicht mögen. */
export function pdfDateiname(titel: string | null | undefined, datumText: string): string {
  const basis = (titel ?? "")
    .replace(/[\u0000-\u001f\u007f\\/:*?"<>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 150)
    .trim();
  return `${basis || `Fotos vom ${datumText}`}.pdf`;
}
