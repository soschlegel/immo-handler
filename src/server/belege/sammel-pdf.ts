// Sammel-PDF der Jahresmappe: Deckblatt und Übersicht (pdfkit), danach die Belege – PDFs als Seiten angehängt
// (pdf-lib), JPEG/PNG/WebP/TIFF als Bildseiten (über `bildFuerPdf`). Was sich nicht einbetten lässt (andere
// Dateitypen, verschlüsselte oder defekte PDFs, fehlende Dateien), steht in der Übersicht mit „nicht im PDF
// enthalten, siehe ZIP“ – nichts fällt still weg.
//
// Nutzt sharp (über bilder.ts): nicht aus Dateien importieren, die der Worker lädt (AGENTS.md). Das Ergebnis liegt im
// Speicher; die Grenzen prüft vorher der Dienst (EXPORT_GRENZEN.pdf).

import { PDFDocument, type PDFPage } from "@cantoo/pdf-lib";
import { VERMERK_NICHT_IM_PDF } from "@/lib/belege/uebersicht";
import { RegelFehler } from "@/server/access/fehler";
import type { BelegExport } from "@/server/dienste/belege";
import { entferneAktiveInhalte } from "@/server/pdf/aktive-inhalte";
import { bildFuerPdf, MELDUNG_BILD_ZU_GROSS } from "@/server/pdf/bilder";
import { leseAbgelegteDatei } from "@/server/speicher";
import { uebersichtPdf } from "./uebersicht-pdf";

const A4 = { breite: 595.28, hoehe: 841.89 };
const RAND = 36;

type Ergebnis = { seiten: number } | { grund: string };

function istPng(d: Uint8Array): boolean {
  return d.length > 8 && d[0] === 0x89 && d[1] === 0x50 && d[2] === 0x4e && d[3] === 0x47;
}

/** Hängt eine Datei an das Ziel-PDF an; liefert die Seitenzahl oder den Grund, warum es nicht geht. */
async function haengeAn(ziel: PDFDocument, daten: Uint8Array, mimeTyp: string): Promise<Ergebnis> {
  if (mimeTyp === "application/pdf") {
    let quelle: PDFDocument;
    try {
      quelle = await PDFDocument.load(daten, { updateMetadata: false });
    } catch (fehler) {
      return { grund: fehler instanceof Error && /encrypt/i.test(`${fehler.name} ${fehler.message}`) ? "verschlüsselt" : "PDF nicht lesbar" };
    }
    if (quelle.isEncrypted) return { grund: "verschlüsselt" };
    let seiten: PDFPage[];
    try {
      seiten = await ziel.copyPages(quelle, quelle.getPageIndices());
    } catch {
      return { grund: "PDF nicht lesbar" };
    }
    if (seiten.length === 0) return { grund: "PDF ohne Seiten" };
    for (const s of seiten) {
      entferneAktiveInhalte(s);
      ziel.addPage(s);
    }
    return { seiten: seiten.length };
  }
  if (mimeTyp.startsWith("image/")) {
    const bild = await bildFuerPdf(daten, mimeTyp, { kante: 2000, qualitaet: 82 });
    if (bild.zuGross) return { grund: MELDUNG_BILD_ZU_GROSS };
    if (!bild.daten) return { grund: "Bildformat nicht einbettbar" };
    try {
      const eingebettet = istPng(bild.daten) ? await ziel.embedPng(bild.daten) : await ziel.embedJpg(bild.daten);
      const massstab = Math.min((A4.breite - 2 * RAND) / eingebettet.width, (A4.hoehe - 2 * RAND) / eingebettet.height);
      const w = eingebettet.width * massstab;
      const h = eingebettet.height * massstab;
      const seite = ziel.addPage([A4.breite, A4.hoehe]);
      seite.drawImage(eingebettet, { x: (A4.breite - w) / 2, y: (A4.hoehe - h) / 2, width: w, height: h });
      return { seiten: 1 };
    } catch {
      return { grund: "Bild nicht lesbar" };
    }
  }
  return { grund: "Dateityp nicht einbettbar" };
}

export interface SammelPdfErgebnis {
  pdf: Uint8Array;
  /** Dokument-Id → Seitenbereich bzw. Vermerk (für Tests und Anzeige) */
  verweise: Map<string, string>;
  seiten: number;
}

export async function belegSammelPdf(
  exp: BelegExport,
  lese: (sha256: string) => Promise<Uint8Array> = leseAbgelegteDatei,
  o: { erstelltAm?: Date } = {},
): Promise<SammelPdfErgebnis> {
  const ziel = await PDFDocument.create({ updateMetadata: false });
  const ergebnisse = new Map<string, Ergebnis>();
  for (const d of exp.dateien) {
    if (!d.vorhanden) {
      ergebnisse.set(d.id, { grund: "Datei fehlt in der Ablage" });
      continue;
    }
    ergebnisse.set(d.id, await haengeAn(ziel, await lese(d.sha256), d.mimeTyp));
  }

  // Übersicht mit Seitenangaben: Ihre Länge hängt (selten) von den Seitenzahlen ab – so lange setzen, bis sie stimmt.
  let deckSeiten = 1;
  let deck: PDFDocument | null = null;
  let verweise = new Map<string, string>();
  let passt = false;
  for (let versuch = 0; versuch < 4; versuch++) {
    verweise = new Map();
    let seite = deckSeiten + 1;
    for (const d of exp.dateien) {
      const e = ergebnisse.get(d.id)!;
      if ("seiten" in e) {
        verweise.set(d.id, e.seiten === 1 ? `S. ${seite}` : `S. ${seite}–${seite + e.seiten - 1}`);
        seite += e.seiten;
      } else {
        verweise.set(d.id, `${VERMERK_NICHT_IM_PDF} (${e.grund})`);
      }
    }
    const bytes = await uebersichtPdf(exp.mappe, (id) => verweise.get(id) ?? "", { erstelltAm: o.erstelltAm, dateiSpalte: "Im PDF" });
    deck = await PDFDocument.load(bytes);
    if (deck.getPageCount() === deckSeiten) {
      passt = true;
      break;
    }
    deckSeiten = deck.getPageCount();
  }
  // Sonst stünden falsche Seitenverweise in der Übersicht.
  if (!passt) throw new RegelFehler("Die Übersicht des Sammel-PDFs ließ sich nicht mit stimmenden Seitenzahlen setzen. Bitte die Belege als ZIP exportieren.");
  const deckKopien = await ziel.copyPages(deck!, deck!.getPageIndices());
  deckKopien.forEach((s, i) => ziel.insertPage(i, s));

  ziel.setTitle(`${exp.mappe.bereichTitel}: Jahresmappe ${exp.mappe.jahr}`);
  ziel.setSubject("Jahresmappe");
  ziel.setLanguage("de-DE");
  ziel.setCreator("Immobilienverwaltung");
  ziel.setProducer("Immobilienverwaltung (pdfkit, pdf-lib)");
  ziel.setCreationDate(o.erstelltAm ?? new Date());
  const pdf = await ziel.save({ useObjectStreams: true });
  return { pdf, verweise, seiten: ziel.getPageCount() };
}
