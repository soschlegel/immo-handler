"use server";

import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { speichereErinnerungsEinstellungen } from "@/server/dienste/erinnerungen";
import { entferneGeraet, meldeGeraetAn, sendeProbemitteilung, setzeMieterMitteilungenErlaubt, setzeMitteilungenErlaubt } from "@/server/dienste/erinnerungen-geraete";

// Einstellungen › Erinnerungen (Paket „erinnerungen“). Die Rechte prüfen die Dienste: nur die eigene Person, nur Web-Sitzung;
// der Schalter für die ganze Installation nur ADMIN.

export async function speichereErinnerungsEinstellungenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => speichereErinnerungsEinstellungen(akteur, formularDaten(daten))));
}

/** Abonnement aus `PushManager.subscribe` (vom Browser dieses Geräts). */
export async function meldeGeraetAnAktion(abo: { endpoint: string; keys: { p256dh: string; auth: string }; geraet: string }): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => meldeGeraetAn(akteur, abo)));
}

export async function entferneGeraetAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => entferneGeraet(akteur, text(daten, "id"))));
}

export type ProbeErgebnis = AktionsErgebnis | { status: "gesendet"; ok: number; fehler: number; zeitpunkt: number };

export async function sendeProbemitteilungAktion(): Promise<ProbeErgebnis> {
  const a = await fuehreAus((akteur) => sendeProbemitteilung(akteur));
  if (!a.ok) return a.ergebnis;
  return { status: "gesendet", ok: a.wert.ok, fehler: a.wert.fehler + a.wert.spaeter, zeitpunkt: Date.now() };
}

export async function setzeMitteilungenErlaubtAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => setzeMitteilungenErlaubt(akteur, text(daten, "erlaubt") === "ja")));
}

export async function setzeMieterMitteilungenErlaubtAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => setzeMieterMitteilungenErlaubt(akteur, daten.getAll("mieterErlaubt").includes("ja"))));
}
