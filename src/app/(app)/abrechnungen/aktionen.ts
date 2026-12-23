"use server";

import { redirect } from "next/navigation";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { setzeAbrechnungsNotiz } from "@/server/dienste/abrechnung-fest";
import { uebernimmGrundsteuer } from "@/server/dienste/abrechnung-grundsteuer";
import { setzeAbrechnungsVersand } from "@/server/dienste/abrechnung-versand";
import { uebernimmKiVorschlag } from "@/server/dienste/abrechnung-ki";
import {
  aendereAbrechnung,
  legeAbrechnungAn,
  loescheAbrechnung,
  setzeAbrechnungsStatus,
} from "@/server/dienste/abrechnungen";
import { einheitAbschnittHref } from "@/lib/einheit-reiter";

/** Legt eine Abrechnung für die Wohnung `wohnungId` an (verstecktes Feld oder Auswahl). */
export async function legeAbrechnungAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => legeAbrechnungAn(akteur, text(daten, "wohnungId"), formularDaten(daten)));
  if (!a.ok) return a.ergebnis;
  redirect(`/abrechnungen/${a.wert.id}`);
}

export async function aendereAbrechnungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) => aendereAbrechnung(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))),
  );
}

/** Paket „sperre2“: nur die Notiz (geht auch an einer versendeten Abrechnung). */
export async function setzeAbrechnungsNotizAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) => setzeAbrechnungsNotiz(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))),
  );
}

export async function setzeStatusAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) =>
      setzeAbrechnungsStatus(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten)),
    ),
  );
}

/** Paket „mietkonto“: Versanddatum und Fälligkeit des Ergebnisses. */
export async function setzeVersandAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) => setzeAbrechnungsVersand(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))),
  );
}

export async function uebernimmKiVorschlagAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) => uebernimmKiVorschlag(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))),
  );
}

/** Grundsteuer der Wohnung als Posten übernehmen, mit einem vorhandenen Posten verknüpfen bzw. den Posten aktualisieren (nur NEBENKOSTEN). */
export async function uebernimmGrundsteuerAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => uebernimmGrundsteuer(akteur, text(daten, "id"), text(daten, "baseVersion"))));
}

export async function loescheAbrechnungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => loescheAbrechnung(akteur, text(daten, "id")));
  if (!a.ok) return a.ergebnis;
  redirect(einheitAbschnittHref(a.wert.wohnungId, "abrechnungen"));
}
