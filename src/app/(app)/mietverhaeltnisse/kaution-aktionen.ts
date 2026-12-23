"use server";

// Server Actions für Kaution und Mahnwesen (Paket „kaution“): rufen nur die Dienste.

import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { aendereKautionsbewegung, legeKautionsbewegungAn, loescheKautionsbewegung, setzeKautionsangaben } from "@/server/dienste/kaution";
import { rechneKautionAb } from "@/server/dienste/kaution-abrechnung";
import { erstelleMahnschreiben, vermerkeVersand } from "@/server/dienste/mahnwesen";

export async function setzeKautionsangabenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((a) => setzeKautionsangaben(a, text(daten, "mietverhaeltnisId"), text(daten, "baseVersion"), formularDaten(daten))));
}

export async function legeKautionsbewegungAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((a) => legeKautionsbewegungAn(a, text(daten, "mietverhaeltnisId"), formularDaten(daten))));
}

export async function aendereKautionsbewegungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((a) => aendereKautionsbewegung(a, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))));
}

export async function loescheKautionsbewegungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((a) => loescheKautionsbewegung(a, text(daten, "id"))));
}

/** Abrechnung der Kaution aus dem geführten Dialog (einfache Werte; Ergebnis mit Id des Dokuments). */
export async function rechneKautionAbAktion(mietverhaeltnisId: string, eingabe: Record<string, unknown>) {
  const a = await fuehreAus((akteur) => rechneKautionAb(akteur, mietverhaeltnisId, eingabe));
  if (!a.ok) return { ok: false as const, meldung: a.ergebnis.status === "fehler" ? a.ergebnis.meldung : "", feldFehler: a.ergebnis.status === "fehler" ? (a.ergebnis.feldFehler ?? {}) : {} };
  return { ok: true as const, dokumentId: a.wert.dokumentId, auszahlungCent: a.wert.auszahlungCent };
}

export async function erstelleMahnschreibenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((a) => erstelleMahnschreiben(a, text(daten, "mietverhaeltnisId"), formularDaten(daten))));
}

export async function vermerkeVersandAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((a) => vermerkeVersand(a, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))));
}
