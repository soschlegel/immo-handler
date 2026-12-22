"use server";

import type { AktionsErgebnis } from "@/components/formular/typen";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { aktualisiereMeineErinnerungen, markiereAlleGelesen, markiereErinnerungGelesen } from "@/server/dienste/erinnerungen";

// Paket „erinnerungen“: nur die eigenen Hinweise; die Rechte prüfen die Dienste (nur Web-Sitzung).

export async function markiereGelesenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => markiereErinnerungGelesen(akteur, text(daten, "id"))));
}

/** Ohne Formular (Klick auf den Link eines Hinweises): Fehler sind hier ohne Folgen. */
export async function markiereGelesenBeimOeffnen(id: string): Promise<void> {
  await fuehreAus((akteur) => markiereErinnerungGelesen(akteur, id));
}

export async function markiereAlleGelesenAktion(): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => markiereAlleGelesen(akteur)));
}

export async function jetztPruefenAktion(): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => aktualisiereMeineErinnerungen(akteur)));
}
