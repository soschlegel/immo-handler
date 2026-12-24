// Mehrere Fotos zu einem PDF zusammenfügen (Paket „fotos“): je Foto eine A4-Seite. Regeln (Format, Rand, Auflösung,
// Grenzen) in src/lib/fotos-dokument.ts.
//
// - Jedes Bild wird am Inhalt geprüft (Typ, Endung, Maße) und über `bildFuerPdf` neu kodiert: nach EXIF gedreht,
//   verkleinert, JPEG. Metadaten (GPS, Gerät) und alles, was sonst in der Datei steckt, bleiben zurück.
// - Nacheinander: Geladen (`lese`) ist immer nur ein Original; im Speicher bleiben nur die verkleinerten Seiten.
// - PNG und WebP dekodiert sharp vollständig (JPEG verkleinert es schon beim Lesen), deshalb gilt dafür die kleinere
//   Grenze ORIGINAL_MAX_PIXEL. Zeitgrenze MAX_MS für den ganzen Lauf, geprüft je Seite.
// - Gleiche Fotos in gleicher Reihenfolge ergeben Byte für Byte dasselbe PDF (kein Erstelldatum, keine Zufalls-Id):
//   Die Erkennung doppelter Dateien über den SHA-256 funktioniert damit wie bei jeder anderen Datei.
// - Geht ein Bild nicht, gibt es kein PDF, sondern eine Meldung mit der Seite; nichts fällt still weg.
//
// Nutzt sharp (über bilder.ts): nicht aus Dateien importieren, die der Worker lädt (AGENTS.md).

import { PDFDocument } from "@cantoo/pdf-lib";
import {
  einpassen,
  FOTO_KANTE,
  FOTO_QUALITAET,
  FOTO_TYPEN,
  MAX_FOTOS,
  MAX_FOTOS_EINGABE,
  MELDUNG_GEMISCHT,
  MELDUNG_ZU_VIELE,
  meldungFotosZuGross,
  seitenFormat,
} from "@/lib/fotos-dokument";
import { EingabeFehler } from "@/server/access/fehler";
import { flaecheErlaubt, FOTO_MAX_PIXEL, masseAmInhalt, ORIGINAL_MAX_PIXEL } from "@/server/bildmasse";
import { bereinigeDateiname, MAX_GROESSE, pruefeDatei } from "@/server/speicher";
import { bildFuerPdf, ladeSharp } from "./bilder";

/** Eine hochgeladene oder abgelegte Datei, deren Inhalt erst bei Bedarf geladen wird. */
export interface DateiQuelle {
  name: string;
  groesse: number;
  lese: () => Promise<Uint8Array>;
}

/** So lange darf das Zusammenfügen höchstens dauern (30 Handyfotos brauchen im Test wenige Sekunden). */
export const MAX_MS = 90_000;

export const MELDUNG_OHNE_SHARP = "Auf diesem Server lassen sich Fotos nicht zu einem PDF zusammenfügen. Bitte ein fertiges PDF hochladen.";
export const MELDUNG_DAUER = "Das Zusammenfügen hat zu lange gedauert. Bitte weniger oder kleinere Fotos wählen.";

export async function fotosZuPdf(quellen: readonly DateiQuelle[], o: { feld?: string; maxEingabe?: number; maxMs?: number; jetzt?: () => number } = {}): Promise<Uint8Array> {
  const feld = o.feld ?? "datei";
  const jetzt = o.jetzt ?? Date.now;
  const fehler = (meldung: string) => new EingabeFehler({ [feld]: meldung }, meldung);
  if (quellen.length === 0) throw fehler("Bitte mindestens ein Foto auswählen.");
  if (quellen.length > MAX_FOTOS) throw fehler(MELDUNG_ZU_VIELE);
  const summe = quellen.reduce((s, q) => s + q.groesse, 0);
  const maxEingabe = o.maxEingabe ?? MAX_FOTOS_EINGABE;
  if (summe > maxEingabe) throw fehler(meldungFotosZuGross(summe, maxEingabe));
  if (!(await ladeSharp())) throw fehler(MELDUNG_OHNE_SHARP);

  const ende = jetzt() + (o.maxMs ?? MAX_MS);
  const pdf = await PDFDocument.create({ updateMetadata: false });
  for (const [i, q] of quellen.entries()) {
    if (jetzt() > ende) throw fehler(MELDUNG_DAUER);
    const wo = `Seite ${i + 1} („${bereinigeDateiname(q.name)}“)`;
    const inhalt = await q.lese();
    const geprueft = pruefeDatei(inhalt, q.name);
    if (!geprueft.ok) throw fehler(`${wo}: ${geprueft.meldung}`);
    if (!(FOTO_TYPEN as readonly string[]).includes(geprueft.mimeTyp)) throw fehler(`${wo}: ${MELDUNG_GEMISCHT}`);
    const maxPixel = geprueft.mimeTyp === "image/jpeg" ? FOTO_MAX_PIXEL : ORIGINAL_MAX_PIXEL;
    const masse = masseAmInhalt(inhalt);
    if (masse && !flaecheErlaubt(masse, maxPixel)) {
      throw fehler(`${wo}: Das Foto ist mit ${masse.breite} × ${masse.hoehe} Pixeln zu groß (höchstens ${maxPixel / 1_000_000} Megapixel).`);
    }
    const bild = await bildFuerPdf(inhalt, geprueft.mimeTyp, { kante: FOTO_KANTE, qualitaet: FOTO_QUALITAET, immerNeu: true });
    if (!bild.daten) throw fehler(`${wo}: Das Bild ist beschädigt oder nicht lesbar.`);
    const jpg = await pdf.embedJpg(bild.daten);
    const px = { breite: jpg.width, hoehe: jpg.height };
    const format = seitenFormat(px);
    const lage = einpassen(px, format);
    pdf.addPage([format.breite, format.hoehe]).drawImage(jpg, { x: lage.x, y: lage.y, width: lage.breite, height: lage.hoehe });
  }
  pdf.setLanguage("de-DE");
  pdf.setProducer("Immobilienverwaltung (pdf-lib)");
  const daten = await pdf.save({ useObjectStreams: true });
  if (daten.length > MAX_GROESSE) throw fehler("Das zusammengefügte PDF wäre größer als 25 MB. Bitte auf mehrere Dokumente aufteilen.");
  return daten;
}
