// Aktive Inhalte aus kopierten PDF-Seiten entfernen (Paket „sicher“; mit „schreiben2“ aus belege/sammel-pdf.ts gelöst): für das
// Sammel-PDF der Jahresmappe und die Anlage im Schreiben zur Nebenkostenabrechnung.

import { PDFArray, PDFDict, PDFName, PDFRef, type PDFContext, type PDFObject, type PDFPage } from "@cantoo/pdf-lib";

/**
 * Annotationen, die beim Öffnen oder Anklicken etwas auslösen oder Dateien mitbringen (Paket „sicher“). Sie entfallen
 * in den kopierten Seiten ganz; Formularfelder (Widget) ohne Formular des Ziel-PDFs sind ohnehin nutzlos, einfache
 * Web-Verweise (Link) dürfen mit wegfallen.
 */
const AKTIVE_ANNOTATIONEN = ["Link", "Widget", "Screen", "Movie", "Sound", "RichMedia", "FileAttachment", "3D"].map((n) => PDFName.of(n));

/**
 * `copyPages` übernimmt /Annots und /AA der Seiten samt Aktionen (auch JavaScript; geprüft im Test). Auf den kopierten
 * Seiten werden deshalb die Seiten-Aktionen (/AA) entfernt, aktive Annotationen gestrichen und bei den übrigen
 * (Notizen, Markierungen, Stempel) die Aktionen /A und /AA gelöscht. Der Inhalt der Seite bleibt unverändert.
 */
export function entferneAktiveInhalte(seite: PDFPage): void {
  const knoten = seite.node;
  const ctx = knoten.context;
  // Entfernte Einträge auch als Objekte löschen: `save` schreibt sonst alle kopierten Objekte, erreichbar oder nicht.
  const weg = (dict: PDFDict, schluessel: string) => {
    loescheObjekt(ctx, dict.get(PDFName.of(schluessel)));
    dict.delete(PDFName.of(schluessel));
  };
  weg(knoten, "AA");
  const annots = knoten.lookupMaybe(PDFName.of("Annots"), PDFArray);
  if (!annots) {
    knoten.delete(PDFName.of("Annots"));
    return;
  }
  const behalten: PDFObject[] = [];
  for (let i = 0; i < annots.size(); i++) {
    const verweis = annots.get(i);
    const a = knoten.context.lookupMaybe(verweis, PDFDict);
    if (!a) continue;
    const art = a.lookupMaybe(PDFName.of("Subtype"), PDFName);
    weg(a, "A");
    weg(a, "AA");
    if (art && AKTIVE_ANNOTATIONEN.includes(art)) {
      loescheObjekt(ctx, verweis);
      continue;
    }
    behalten.push(verweis);
  }
  if (behalten.length > 0) knoten.set(PDFName.of("Annots"), knoten.context.obj(behalten));
  else knoten.delete(PDFName.of("Annots"));
}

/** Löscht ein indirektes Objekt aus dem Ziel (direkte Objekte gehen mit ihrem Eintrag). */
function loescheObjekt(ctx: PDFContext, o: PDFObject | undefined): void {
  if (o instanceof PDFRef) ctx.delete(o);
}
