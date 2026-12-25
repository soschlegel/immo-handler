"use server";

// Suche und Nachladen der Dokumentauswahl (Paket „dokumente2“). Rechte und Bedingungen prüft der Dienst je Quelle; ohne
// `fuehreAus`, weil nichts gespeichert wird und die Seite nicht neu geladen werden soll.

import type { DokumentEintrag } from "@/lib/dokumente/eintrag";
import { verlangeAkteur } from "@/server/access/akteur";
import { ZugriffsFehler } from "@/server/access/fehler";
import { holeVerknuepftesDokument, sucheAuswahlDokumente } from "@/server/dienste/dokument-auswahl";

export async function sucheDokumenteAktion(quelle: string, o: { suche?: string; ab?: number; id?: string }): Promise<{ eintraege: DokumentEintrag[]; naechste: number | null; fehler?: true }> {
  try {
    const text = (w: unknown) => (typeof w === "string" ? w : undefined);
    return await sucheAuswahlDokumente(await verlangeAkteur(), String(quelle), { suche: text(o?.suche), id: text(o?.id), ab: typeof o?.ab === "number" && Number.isFinite(o.ab) ? o.ab : 0 });
  } catch (fehler) {
    if (!(fehler instanceof ZugriffsFehler)) console.error(fehler);
    return { eintraege: [], naechste: null, fehler: true };
  }
}

/** Titel und Ort eines gespeicherten Dokuments außerhalb der Auswahl; null, wenn es fehlt oder nicht im Bereich liegt. */
export async function verknuepftesDokumentAktion(id: string): Promise<DokumentEintrag | null> {
  try {
    return await holeVerknuepftesDokument(await verlangeAkteur(), String(id));
  } catch (fehler) {
    if (!(fehler instanceof ZugriffsFehler)) console.error(fehler);
    return null;
  }
}
