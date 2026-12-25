"use server";

// Server Actions des Mieterbereichs: Schaden melden und ergänzen (Paket „schaeden“). Wer das darf, prüft allein der Dienst
// (mieterportal-schaeden.ts); die Ids aus dem Formular sind nur eine Angabe, keine Berechtigung.

import { redirect } from "next/navigation";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { verlangeSitzungsAkteur } from "@/server/access/akteur";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { ergaenzeSchaden, meldeSchaden, merkeSchadenGesehen } from "@/server/dienste/mieterportal-schaeden";
import { dateienAus } from "@/server/formular-dateien";

export async function meldeSchadenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const mv = text(daten, "mietverhaeltnisId");
  const a = await fuehreAus((akteur) => meldeSchaden(akteur, mv, formularDaten(daten), dateienAus(daten, "fotos")), verlangeSitzungsAkteur);
  if (!a.ok) return a.ergebnis;
  redirect(`/mein/${encodeURIComponent(mv)}/schaeden/${a.wert.id}?gemeldet=1`);
}

/** Beim Öffnen der Meldung aufgerufen; scheitert es, bleibt nur der Hinweis stehen. */
export async function merkeSchadenGesehenAktion(mietverhaeltnisId: string, id: string, bis: string): Promise<void> {
  await fuehreAus((akteur) => merkeSchadenGesehen(akteur, String(mietverhaeltnisId), String(id), bis), verlangeSitzungsAkteur);
}

export async function ergaenzeSchadenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) => ergaenzeSchaden(akteur, text(daten, "mietverhaeltnisId"), text(daten, "id"), formularDaten(daten), dateienAus(daten, "fotos")), verlangeSitzungsAkteur),
  );
}
