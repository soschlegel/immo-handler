"use server";

// Server Actions für Aufhebungsverträge (Paket „kuendigung“). Rechte prüfen die Dienste (ab EDITOR, nur Web-Sitzung).
// Unterschriften laufen über die Aktionen des Mietvertrags (`haengeVertragsdokumentAnAktion`).

import { redirect } from "next/navigation";
import { mvAbschnittHref } from "@/lib/mietverhaeltnis-reiter";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { aendereAufhebungsvertrag, erzeugeAufhebungsvertrag, kopiereAufhebungsvertrag, legeAufhebungsvertragAn, uebernimmAufhebungsende, verwerfeAufhebungsvertrag } from "@/server/dienste/aufhebungsvertraege";

export async function legeAufhebungsvertragAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => legeAufhebungsvertragAn(akteur, text(daten, "mietverhaeltnisId")));
  if (!a.ok) return a.ergebnis;
  redirect(`/aufhebungsvertraege/${a.wert.id}`);
}

export async function speichereAufhebungsvertragAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => aendereAufhebungsvertrag(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))));
}

export async function erzeugeAufhebungsvertragAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => erzeugeAufhebungsvertrag(akteur, text(daten, "id"), text(daten, "baseVersion"))));
}

export async function kopiereAufhebungsvertragAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => kopiereAufhebungsvertrag(akteur, text(daten, "id")));
  if (!a.ok) return a.ergebnis;
  redirect(`/aufhebungsvertraege/${a.wert.id}`);
}

export async function verwerfeAufhebungsvertragAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => verwerfeAufhebungsvertrag(akteur, text(daten, "id")));
  if (!a.ok) return a.ergebnis;
  redirect(mvAbschnittHref(a.wert.mietverhaeltnisId, "kuendigung"));
}

export async function uebernimmAufhebungsendeAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => uebernimmAufhebungsende(akteur, text(daten, "id"), formularDaten(daten))));
}
