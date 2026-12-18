"use server";

import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { legeApiKeyAn, widerrufeApiKey } from "@/server/dienste/api-keys";
import { aendereRolle, ladeEin, sperreAus } from "@/server/dienste/nutzer";

/** Ergebnis des Anlegens: der Key steht nur in dieser einen Antwort. */
export type KeyAnlegenErgebnis = AktionsErgebnis | { status: "neu"; key: string; name: string; zeitpunkt: number };

export async function legeApiKeyAnAktion(_: KeyAnlegenErgebnis, daten: FormData): Promise<KeyAnlegenErgebnis> {
  const a = await fuehreAus((akteur) => legeApiKeyAn(akteur, formularDaten(daten)));
  if (!a.ok) return a.ergebnis;
  return { status: "neu", key: a.wert.key, name: a.wert.eintrag.name, zeitpunkt: Date.now() };
}

export async function widerrufeApiKeyAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => widerrufeApiKey(akteur, text(daten, "id"))));
}

// Personen und Einladungen (nur ADMIN; die Rechte prüft der Dienst).

export async function ladeEinAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => ladeEin(akteur, formularDaten(daten))));
}

export async function aendereRolleAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => aendereRolle(akteur, formularDaten(daten))));
}

export async function sperreAusAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => sperreAus(akteur, formularDaten(daten))));
}
