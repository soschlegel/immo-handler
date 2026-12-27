"use server";

// Server Actions des geführten Wegs „Nebenkostenabrechnung erstellen“ (Paket „nebenkosten“). Rechte prüfen die Dienste.

import { redirect } from "next/navigation";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import {
  aktualisiereNebenkosten,
  entferneNebenkostenPosten,
  erstelleNebenkostenabrechnung,
  setzeNebenkostenPosten,
  setzeNebenkostenVorauszahlungen,
  uebernimmKosten,
  uebernimmNeueVorauszahlung,
} from "@/server/dienste/nebenkosten";
import { erzeugeNebenkostenPdf } from "@/server/dienste/nebenkosten-pdf";
import { einsetzerAusFormular } from "@/server/dienste/unterschrift-einsetzen";
import { entscheideCo2Angaben, entscheideStichtag } from "@/server/dienste/stichtage";

/** Legt die Abrechnung des Mietverhältnisses für das Jahr an (oder öffnet die vorhandene) und führt zum Weg. */
export async function erstelleNebenkostenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => erstelleNebenkostenabrechnung(akteur, text(daten, "mietverhaeltnisId"), formularDaten(daten)));
  if (!a.ok) return a.ergebnis;
  redirect(`/abrechnungen/${a.wert.id}/nebenkosten?schritt=${a.wert.neu ? "zeitraum" : "kosten"}`);
}

export async function uebernimmKostenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => uebernimmKosten(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))));
}

export async function aktualisiereNebenkostenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => aktualisiereNebenkosten(akteur, text(daten, "id"), text(daten, "baseVersion"))));
}

export async function setzeNebenkostenPostenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => setzeNebenkostenPosten(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))));
}

export async function entferneNebenkostenPostenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => entferneNebenkostenPosten(akteur, text(daten, "abrechnungId"), text(daten, "baseVersion"), text(daten, "id"))));
}

export async function setzeVorauszahlungenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => setzeNebenkostenVorauszahlungen(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))));
}

export async function uebernimmNeueVorauszahlungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => uebernimmNeueVorauszahlung(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))));
}

/** Paket „stichtage“: Entscheidung zu einem Posten mit gesetzlichem Stichtag (Hausgeld- und Nebenkostenabrechnung). */
export async function entscheideStichtagAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => entscheideStichtag(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))));
}

/** Paket „co2angaben“: CO2-Angaben „treffen nicht zu“ bzw. zurücknehmen. */
export async function entscheideCo2Aktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => entscheideCo2Angaben(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))));
}

export async function erzeugeNebenkostenPdfAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => erzeugeNebenkostenPdf(akteur, text(daten, "id"), formularDaten(daten), einsetzerAusFormular(akteur, daten))));
}
