"use server";

import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { legeApiKeyAn, widerrufeApiKey } from "@/server/dienste/api-keys";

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
