// Fremde PDFs aus einem öffentlichen Formular prüfen (Paket „interessenten“): angenommen wird nur, was unverschlüsselt und lesbar ist
// und keine aktiven Inhalte trägt. Anders als src/server/pdf/aktive-inhalte.ts (entfernt sie aus kopierten Seiten) wird hier nichts
// repariert, sondern abgelehnt: Ein Nachweis bleibt entweder unverändert oder kommt nicht herein.
//
// Geprüft werden alle Objekte der Datei, nicht nur die erreichbaren: Skripte, Start- und Formular-Aktionen, eingebettete Dateien,
// Medien und XFA. Einfache Web-Verweise und Sprungziele sind erlaubt (stehen in vielen Bescheiden).

import { PDFArray, PDFDict, PDFDocument, PDFName, PDFStream, type PDFObject } from "@cantoo/pdf-lib";

export type PdfPruefung = { ok: true; seiten: number } | { ok: false; meldung: string };

const VERSCHLUESSELT = "Dieses PDF ist mit einem Kennwort geschützt. Bitte ohne Schutz speichern oder die Seiten als Foto hochladen.";
const DEFEKT = "Dieses PDF ist beschädigt oder nicht lesbar. Bitte neu speichern oder die Seiten als Foto hochladen.";
const AKTIV = "Dieses PDF enthält Skripte, Formularaktionen oder angehängte Dateien und wird deshalb nicht angenommen. Bitte über „Drucken – als PDF speichern“ neu erzeugen oder die Seiten als Foto hochladen.";

const AKTIONEN = new Set(["JavaScript", "Launch", "SubmitForm", "ImportData", "Rendition", "Movie", "Sound", "GoToE", "RichMediaExecute"]);
const SCHLUESSEL = ["JS", "JavaScript", "XFA", "EmbeddedFiles", "RichMediaContent"];
const ANNOTATIONEN = new Set(["FileAttachment", "RichMedia", "Screen", "Movie", "Sound", "3D"]);

const name = (o: PDFObject | undefined) => (o instanceof PDFName ? o.decodeText() : null);

function istAktiv(d: PDFDict): boolean {
  if (SCHLUESSEL.some((k) => d.has(PDFName.of(k)))) return true;
  if (AKTIONEN.has(name(d.get(PDFName.of("S"))) ?? "")) return true;
  if (name(d.get(PDFName.of("Type"))) === "EmbeddedFile") return true;
  return ANNOTATIONEN.has(name(d.get(PDFName.of("Subtype"))) ?? "");
}

function enthaeltAktives(doc: PDFDocument): boolean {
  const offen: PDFObject[] = doc.context.enumerateIndirectObjects().map(([, o]) => o);
  while (offen.length > 0) {
    const o = offen.pop()!;
    const d = o instanceof PDFStream ? o.dict : o;
    if (d instanceof PDFDict) {
      if (istAktiv(d)) return true;
      offen.push(...d.values());
    } else if (d instanceof PDFArray) offen.push(...d.asArray());
  }
  return false;
}

export async function pruefeFremdesPdf(daten: Uint8Array, maxSeiten: number): Promise<PdfPruefung> {
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(daten, { updateMetadata: false });
  } catch (fehler) {
    const verschluesselt = fehler instanceof Error && /encrypt/i.test(`${fehler.name} ${fehler.message}`);
    return { ok: false, meldung: verschluesselt ? VERSCHLUESSELT : DEFEKT };
  }
  if (doc.isEncrypted) return { ok: false, meldung: VERSCHLUESSELT };
  let seiten: number;
  try {
    seiten = doc.getPageCount();
    if (enthaeltAktives(doc)) return { ok: false, meldung: AKTIV };
  } catch {
    return { ok: false, meldung: DEFEKT };
  }
  if (seiten < 1) return { ok: false, meldung: DEFEKT };
  if (seiten > maxSeiten) return { ok: false, meldung: `Dieses PDF hat ${seiten} Seiten. Bitte nur die nötigen Seiten hochladen (höchstens ${maxSeiten}).` };
  return { ok: true, seiten };
}
