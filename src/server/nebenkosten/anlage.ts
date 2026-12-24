// Anlage an das Schreiben zur Nebenkostenabrechnung hängen (Paket „schreiben2“): gewählte Seiten eines PDFs, z. B. der
// Einzelabrechnung des Messdienstes, hinter Anschreiben und Aufstellung. Die Seiten bleiben, wie sie sind (keine Kopfzeile, keine
// Zählung); aktive Inhalte (Skripte, Verweise, Formularfelder) fallen weg wie im Sammel-PDF.

import { PDFDocument, type PDFPage } from "@cantoo/pdf-lib";
import { leseSeitenbereich } from "@/lib/schreiben/seitenbereich";
import { EingabeFehler } from "@/server/access/fehler";
import { entferneAktiveInhalte } from "@/server/pdf/aktive-inhalte";

/** Höchstzahl angehängter Seiten; mehr gehört nicht in ein Schreiben. */
export const MAX_ANLAGE_SEITEN = 100;

const VERSCHLUESSELT = "Diese Datei ist verschlüsselt oder mit einem Kennwort geschützt und lässt sich nicht anhängen. Bitte ungeschützt neu hochladen.";
const DEFEKT = "Diese Datei ist beschädigt oder kein lesbares PDF und lässt sich nicht anhängen.";

async function oeffne(daten: Uint8Array): Promise<PDFDocument> {
  let quelle: PDFDocument;
  try {
    quelle = await PDFDocument.load(daten, { updateMetadata: false });
  } catch (fehler) {
    const verschluesselt = fehler instanceof Error && /encrypt/i.test(`${fehler.name} ${fehler.message}`);
    throw new EingabeFehler({ anlageId: verschluesselt ? VERSCHLUESSELT : DEFEKT }, verschluesselt ? VERSCHLUESSELT : DEFEKT);
  }
  if (quelle.isEncrypted) throw new EingabeFehler({ anlageId: VERSCHLUESSELT }, VERSCHLUESSELT);
  return quelle;
}

/** Hängt die Seiten `bereich` („1–8“, leer = alle) aus `anlage` an `schreiben`; Titel und Angaben des Schreibens bleiben. */
export async function mitAnlage(schreiben: Uint8Array, anlage: Uint8Array, bereich: string | null): Promise<Buffer> {
  const quelle = await oeffne(anlage);
  let seiten: PDFPage[];
  const ziel = await PDFDocument.load(schreiben, { updateMetadata: false });
  let anzahl: number;
  try {
    anzahl = quelle.getPageCount();
  } catch {
    throw new EingabeFehler({ anlageId: DEFEKT }, DEFEKT);
  }
  const wahl = leseSeitenbereich(bereich, anzahl);
  if (!wahl.ok) throw new EingabeFehler({ anlageSeiten: wahl.meldung });
  if (wahl.seiten.length === 0) throw new EingabeFehler({ anlageId: DEFEKT }, DEFEKT);
  if (wahl.seiten.length > MAX_ANLAGE_SEITEN) throw new EingabeFehler({ anlageSeiten: `Höchstens ${MAX_ANLAGE_SEITEN} Seiten; bitte einen Bereich angeben.` });
  try {
    seiten = await ziel.copyPages(quelle, wahl.seiten.map((n) => n - 1));
  } catch {
    throw new EingabeFehler({ anlageId: DEFEKT }, DEFEKT);
  }
  for (const s of seiten) {
    entferneAktiveInhalte(s);
    ziel.addPage(s);
  }
  return Buffer.from(await ziel.save({ useObjectStreams: true }));
}
