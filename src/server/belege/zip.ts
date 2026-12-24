// Export der Jahresmappe als ZIP (gestreamt): Uebersicht.pdf und Uebersicht.csv, dann je Art ein Ordner mit den
// Dateien („JJJJ-MM-TT_Titel.ext“). Fehlt eine Datei in der Ablage, steht das in der Übersicht – nichts fällt still weg.

import { mappenCsv } from "@/lib/belege/csv";
import { ORDNER, PfadVergabe } from "@/lib/belege/dateinamen";
import type { BelegExport } from "@/server/dienste/belege";
import { leseAbgelegteDatei } from "@/server/speicher";
import { zipStrom, type ZipEintrag } from "@/server/zip/zip-strom";
import { uebersichtPdf } from "./uebersicht-pdf";

export const VERMERK_FEHLT = "Datei fehlt in der Ablage";

/** Pfade im ZIP je Dokument-Id (fehlende Dateien mit Vermerk). */
export function zipPfade(exp: BelegExport): Map<string, string> {
  const vergabe = new PfadVergabe();
  const pfade = new Map<string, string>();
  for (const d of exp.dateien) {
    pfade.set(d.id, d.vorhanden ? vergabe.pfad(ORDNER[d.gruppe], d.datum, d.titel, d.dateiname, d.mimeTyp) : VERMERK_FEHLT);
  }
  return pfade;
}

/** `vorweg`: weitere fertige Dateien am Anfang (Paket „steuer2“: das PDF für den Steuerberater). */
export async function belegZip(
  exp: BelegExport,
  lese: (sha256: string) => Promise<Uint8Array> = leseAbgelegteDatei,
  vorweg: readonly { name: string; daten: Uint8Array }[] = [],
): Promise<ReadableStream<Uint8Array>> {
  const pfade = zipPfade(exp);
  const verweis = (id: string) => pfade.get(id) ?? "";
  const jetzt = new Date();
  // Übersicht vorab (klein), damit ein Fehler dort noch als Fehlerantwort statt als abgebrochener Download ankommt.
  const pdf = await uebersichtPdf(exp.mappe, verweis, { erstelltAm: jetzt });
  const csv = new TextEncoder().encode(mappenCsv(exp.mappe, verweis));
  const eintraege: ZipEintrag[] = [
    ...vorweg.map((v) => ({ name: v.name, inhalt: async () => v.daten, geaendert: jetzt })),
    { name: "Uebersicht.pdf", inhalt: async () => pdf, geaendert: jetzt },
    { name: "Uebersicht.csv", inhalt: async () => csv, geaendert: jetzt },
    ...exp.dateien
      .filter((d) => d.vorhanden)
      .map((d) => ({ name: pfade.get(d.id)!, inhalt: () => lese(d.sha256), geaendert: d.datum })),
  ];
  return zipStrom(eintraege);
}
