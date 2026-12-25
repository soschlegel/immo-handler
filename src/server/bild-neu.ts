// Einzelne Bilder, die Dokumente werden (Paket „nacharbeit8“): neu kodieren wie die Seiten eines Foto-PDFs, damit weder Ort und
// Gerät noch andere eingebettete Inhalte gespeichert werden.
//
// - JPEG (Kamerafoto): über `bildFuerPdf` mit `immerNeu` nach EXIF gedreht, längste Kante FOTO_KANTE, Qualität FOTO_QUALITAET.
// - PNG und WebP (Bildschirmfoto, Zeichnung, Grafik mit Transparenz): Format und Pixel bleiben, nur die Metadaten fallen weg
//   (`bild-metadaten.ts`). Als JPEG verlören sie die Transparenz und bekämen Ränder an Schrift und Linien; sharp könnte das Format
//   behalten, müsste aber neu packen – das Herausnehmen der Metadaten ändert dagegen nachweislich kein Pixel.
// - TIFF (Scanner, auch mehrseitig), PDF und Text bleiben.
// - Ein JPEG, an dem nichts mehr zu tun ist (keine Metadaten, höchstens FOTO_KANTE groß – z. B. ein Zuschnitt aus dem Browser oder
//   ein schon neu kodiertes), bleibt unverändert: Mehrfaches Ablegen kostet keine Qualität und ergibt denselben Hash.
// - Ohne sharp oder nach einem Fehler von sharp werden die Metadaten ohne Neu-Kodieren entfernt; geht auch das nicht, gibt es eine
//   Meldung, nie das Original.
//
// Dieselbe Datei ergibt immer dasselbe Ergebnis; `urHash` nennt zusätzlich den Hash der gesendeten Datei, damit „schon vorhanden“
// auch Dokumente findet, die vor diesem Paket unverändert abgelegt wurden.
//
// Nutzt sharp (über bilder.ts): nicht aus Dateien importieren, die der Worker lädt (AGENTS.md).

import { FOTO_KANTE, FOTO_QUALITAET } from "@/lib/fotos-dokument";
import { masseAmInhalt } from "@/server/bildmasse";
import { ohneMetadaten, verlangeOhneMetadaten } from "@/server/bild-metadaten";
import type { HochgeladeneDatei } from "@/server/dienste/dokumente";
import { pruefeFotoMasse } from "@/server/foto-masse";
import { plaetze } from "@/server/last/plaetze";
import { bildFuerPdf } from "@/server/pdf/bilder";
import { pruefeDatei, sha256 } from "@/server/speicher";

export async function kodiereNeu(datei: HochgeladeneDatei, o: { feld?: string; pixelBehalten?: boolean } = {}): Promise<HochgeladeneDatei> {
  const feld = o.feld ?? "datei";
  const geprueft = pruefeDatei(datei.inhalt, datei.name);
  // Unpassende Dateien lehnt der Dienst danach mit seiner Meldung ab.
  if (!geprueft.ok || !geprueft.mimeTyp.startsWith("image/")) return datei;
  pruefeFotoMasse(datei.inhalt, feld);
  const mit = (inhalt: Uint8Array): HochgeladeneDatei => (inhalt === datei.inhalt ? datei : { ...datei, inhalt, urHash: datei.urHash ?? sha256(datei.inhalt) });
  if (geprueft.mimeTyp !== "image/jpeg" || o.pixelBehalten) return mit(verlangeOhneMetadaten(datei.inhalt, geprueft.mimeTyp, feld));
  const masse = masseAmInhalt(datei.inhalt);
  if (masse && Math.max(masse.breite, masse.hoehe) <= FOTO_KANTE && ohneMetadaten(datei.inhalt, "image/jpeg") === datei.inhalt) return datei;
  const bild = await plaetze.bilder.mit(() => bildFuerPdf(datei.inhalt, "image/jpeg", { kante: FOTO_KANTE, qualitaet: FOTO_QUALITAET, immerNeu: true }));
  return mit(bild.daten ?? verlangeOhneMetadaten(datei.inhalt, "image/jpeg", feld));
}
