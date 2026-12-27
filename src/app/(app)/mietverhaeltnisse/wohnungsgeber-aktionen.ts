"use server";

// Wohnungsgeberbestätigung, Bestätigung des Auszugs und Bankverbindung des Mieters (Paket „interessenten“). Rechte prüfen die Dienste.

import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { setzeMieterBank } from "@/server/dienste/mieter-bank";
import { einsetzerAusFormular } from "@/server/dienste/unterschrift-einsetzen";
import { erzeugeAuszugsbestaetigung, erzeugeWohnungsgeberbestaetigung, setzeWohnungsgeberStand } from "@/server/dienste/wohnungsgeber";

export async function erzeugeWgbAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => erzeugeWohnungsgeberbestaetigung(akteur, text(daten, "mietverhaeltnisId"), { ...formularDaten(daten), festhalten: daten.getAll("festhalten").includes("ja") })));
}

export async function setzeWgbStandAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => setzeWohnungsgeberStand(akteur, text(daten, "mietverhaeltnisId"), text(daten, "baseVersion"), formularDaten(daten))));
}

export async function erzeugeAuszugsbestaetigungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => erzeugeAuszugsbestaetigung(akteur, text(daten, "mietverhaeltnisId"), formularDaten(daten), einsetzerAusFormular(akteur, daten))));
}

export async function setzeMieterBankAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => setzeMieterBank(akteur, text(daten, "mietverhaeltnisId"), formularDaten(daten))));
}
