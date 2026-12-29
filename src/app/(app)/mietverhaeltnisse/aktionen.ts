"use server";

import { redirect } from "next/navigation";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { einheitReiterHref } from "@/lib/einheit-reiter";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import {
  aendereMietverhaeltnis,
  beendeMietverhaeltnis,
  legeMietverhaeltnisAn,
  loescheMietverhaeltnis,
} from "@/server/dienste/mietverhaeltnisse";

/** Legt ein Mietverhältnis für die Wohnung `wohnungId` an; die Seite der Wohnung bleibt offen. */
export async function legeMietverhaeltnisAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) => legeMietverhaeltnisAn(akteur, text(daten, "wohnungId"), { ...formularDaten(daten), wgbAufgabe: daten.getAll("wgbAufgabe").includes("ja") })),
  );
}

export async function aendereMietverhaeltnisAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) =>
      aendereMietverhaeltnis(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten)),
    ),
  );
}

export async function beendeMietverhaeltnisAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) =>
      beendeMietverhaeltnis(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten)),
    ),
  );
}

export async function loescheMietverhaeltnisAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => loescheMietverhaeltnis(akteur, text(daten, "id")));
  if (!a.ok) return a.ergebnis;
  redirect(einheitReiterHref(a.wert.wohnungId, "vermietung"));
}
