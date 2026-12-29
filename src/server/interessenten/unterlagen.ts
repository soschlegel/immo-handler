// Nachweise aus dem öffentlichen Formular aufbereiten (Paket „interessenten“). Muster: src/server/schaden-fotos.ts. Ohne Akteur: Link,
// Phase und Begrenzungen prüft interessentenportal.ts VORHER.
//
// - Nur PDF und Bilder (JPEG, PNG, WebP), erkannt am Inhalt; Name, Endung und gemeldeter Typ zählen nicht.
// - Bilder werden immer neu kodiert (JPEG, ohne Ort, Gerät und eingebettete Inhalte), nie das Original gespeichert.
// - Höchstens 10 MB. Lädt die Verwaltung hoch (`grosseFotos`), dürfen Fotos bis 25 MB groß sein: Sie werden wie alle auf KANTE
//   verkleinert (Paket „kleinkram“). Der öffentliche Weg bleibt bei 10 MB.
// - PDFs bleiben unverändert oder werden abgelehnt (`pruefeFremdesPdf`: Kennwort, Skripte, Anhänge, zu viele Seiten).
// - Der Dateiname entsteht aus Art und Nummer.
//
// Nutzt sharp (über bilder.ts): nicht aus Dateien importieren, die der Worker lädt.

import { FOTO_QUALITAET, FOTO_TYPEN } from "@/lib/fotos-dokument";
import { MAX_UNTERLAGE_BYTES, MAX_UNTERLAGE_FOTO_BYTES, MAX_UNTERLAGE_SEITEN, UNTERLAGE_TEXT, type UnterlageArt } from "@/lib/interessenten/arten";
import { EingabeFehler } from "@/server/access/fehler";
import { flaecheErlaubt, FOTO_MAX_PIXEL, masseAmInhalt, ORIGINAL_MAX_PIXEL } from "@/server/bildmasse";
import { plaetze } from "@/server/last/plaetze";
import { bildFuerPdf } from "@/server/pdf/bilder";
import { pruefeFremdesPdf } from "@/server/pdf/fremdes-pdf";
import type { DateiQuelle } from "@/server/pdf/fotos-pdf";
import { erkenneTyp, sha256 } from "@/server/speicher";

/** Kante der neu kodierten Bilder: abfotografierte A4-Seiten bleiben lesbar. */
const KANTE = 2400;
const fehler = (meldung: string) => new EingabeFehler({ datei: meldung }, meldung);

export interface FertigeUnterlage {
  inhalt: Uint8Array;
  hash: string;
  mimeTyp: "application/pdf" | "image/jpeg";
}

/** Prüft Auswahl und Größe, ohne den Inhalt zu lesen. Mit `grosseFotos` steht erst nach dem Lesen fest, ob es ein Foto ist. */
export function pruefeUnterlageAuswahl(quellen: readonly DateiQuelle[], grosseFotos = false): DateiQuelle {
  const echte = quellen.filter((q) => q.groesse > 0);
  if (echte.length === 0) throw fehler("Bitte eine Datei auswählen.");
  if (echte.length > 1) throw fehler("Bitte eine Datei nach der anderen hochladen.");
  if (grosseFotos && echte[0].groesse > MAX_UNTERLAGE_FOTO_BYTES) throw fehler("Die Datei ist größer als 25 MB. Fotos sind bis 25 MB möglich, PDFs bis 10 MB.");
  if (!grosseFotos && echte[0].groesse > MAX_UNTERLAGE_BYTES) throw fehler("Die Datei ist größer als 10 MB. Bitte verkleinern oder in Teilen hochladen.");
  return echte[0];
}

export async function bereiteUnterlageAuf(quelle: DateiQuelle, grosseFotos = false): Promise<FertigeUnterlage> {
  return plaetze.interessenten.mit(async () => {
    const inhalt = await quelle.lese();
    if (inhalt.length > (grosseFotos ? MAX_UNTERLAGE_FOTO_BYTES : MAX_UNTERLAGE_BYTES)) throw fehler(`Die Datei ist größer als ${grosseFotos ? 25 : 10} MB.`);
    const typ = erkenneTyp(inhalt);
    if (typ === "application/pdf" && inhalt.length > MAX_UNTERLAGE_BYTES) throw fehler("Das PDF ist größer als 10 MB. Bitte verkleinern oder in Teilen hochladen.");
    if (typ === "application/pdf") {
      const p = await pruefeFremdesPdf(inhalt, MAX_UNTERLAGE_SEITEN);
      if (!p.ok) throw fehler(p.meldung);
      return { inhalt, hash: sha256(inhalt), mimeTyp: typ };
    }
    if (!typ || !(FOTO_TYPEN as readonly string[]).includes(typ)) throw fehler("Bitte ein PDF oder ein Foto (JPEG, PNG oder WebP) hochladen.");
    if (!flaecheErlaubt(masseAmInhalt(inhalt), typ === "image/jpeg" ? FOTO_MAX_PIXEL : ORIGINAL_MAX_PIXEL)) throw fehler("Das Bild ist beschädigt oder hat zu viele Bildpunkte.");
    const bild = await bildFuerPdf(inhalt, typ, { kante: KANTE, qualitaet: FOTO_QUALITAET, immerNeu: true });
    if (!bild.daten) throw fehler("Das Bild ist beschädigt oder nicht lesbar.");
    return { inhalt: bild.daten, hash: sha256(bild.daten), mimeTyp: "image/jpeg" };
  });
}

/** „Einkommensnachweis-2.pdf“ */
export function unterlageName(art: UnterlageArt, nr: number, mimeTyp: string): string {
  return `${UNTERLAGE_TEXT[art].replace(/\s+/g, "-")}-${nr}.${mimeTyp === "application/pdf" ? "pdf" : "jpg"}`;
}
