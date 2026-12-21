// Vorschau für Dokumente, die Browser nicht anzeigen (TIFF): erste Seite als JPEG über sharp (src/server/pdf/bilder.ts).
// Eigene Datei, damit der Worker (gebündelt) sharp nicht mitzieht.

import { istTiff } from "@/lib/dateitypen";
import { NichtGefundenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { plaetze } from "@/server/last/plaetze";
import { tiffVorschau } from "@/server/pdf/bilder";
import { ladeDokumentDatei } from "./dokumente";

export const MELDUNG_KEINE_VORSCHAU = "Für diese Datei lässt sich keine Vorschau erzeugen. Bitte herunterladen.";

/** Vorschau eines TIFF-Dokuments (erste Seite als JPEG). Andere Typen und ohne sharp: 404 mit Meldung. */
export async function ladeDokumentVorschau(akteur: Akteur, id: string) {
  const d = await ladeDokumentDatei(akteur, id);
  if (!istTiff(d.mimeTyp)) throw new NichtGefundenFehler("Eine Vorschau gibt es nur für TIFF-Dateien.");
  // Höchstens 4 Vorschauen gleichzeitig je Prozess (Paket „sicher“); sonst 429 mit Retry-After.
  const jpeg = await plaetze.vorschau.mit(() => tiffVorschau(d.inhalt));
  if (!jpeg) throw new NichtGefundenFehler(MELDUNG_KEINE_VORSCHAU);
  const basis = d.dateiname.replace(/\.[^.]*$/, "") || "dokument";
  return { inhalt: jpeg, mimeTyp: "image/jpeg", dateiname: `${basis} (Vorschau Seite 1).jpg` };
}
