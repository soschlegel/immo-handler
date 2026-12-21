// Prüfung der Maße hochgeladener Fotos (Paket „sicher“): Übergabeprotokoll und Exposé. Grenzen in `bildmasse.ts`.

import { EingabeFehler } from "@/server/access/fehler";
import { flaecheErlaubt, FOTO_MAX_PIXEL, masseAmInhalt } from "@/server/bildmasse";

/**
 * Maße eines Fotos aus dem Dateikopf: über FOTO_MAX_PIXEL (250 MP; Handyfotos bis 200 MP passen) abgelehnt – sonst
 * ließe sich mit einer kleinen Datei riesiger Fläche der PDF-Bau lahmlegen. Ohne lesbare Maße wird das Foto
 * angenommen (die Dateiprüfung hat den Typ schon am Inhalt erkannt); beim PDF-Bau wird es dann nicht eingebettet,
 * sondern sichtbar vermerkt (`bildFuerPdf`).
 */
export function pruefeFotoMasse(inhalt: Uint8Array, feld = "datei"): void {
  const m = masseAmInhalt(inhalt);
  if (m && !flaecheErlaubt(m, FOTO_MAX_PIXEL)) {
    throw new EingabeFehler({
      [feld]: `Das Foto ist mit ${m.breite} × ${m.hoehe} Pixeln zu groß (höchstens ${FOTO_MAX_PIXEL / 1_000_000} Megapixel). Bitte verkleinert hochladen.`,
    });
  }
}
