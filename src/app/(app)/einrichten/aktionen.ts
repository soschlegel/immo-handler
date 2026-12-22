"use server";

import type { AktionsErgebnis } from "@/components/formular/typen";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { blendeKarteAus, blendePruefungAus, blendePruefungEin } from "@/server/dienste/einrichtung";

// Paket „einstieg“: eigener Stand der Liste „Was noch fehlt“; die Rechte prüfen die Dienste (nur Web-Sitzung).

export async function blendePruefungAusAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => blendePruefungAus(akteur, { pruefung: text(daten, "pruefung") })));
}

export async function blendePruefungEinAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => blendePruefungEin(akteur, { pruefung: text(daten, "pruefung") })));
}

export async function blendeKarteAusAktion(): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => blendeKarteAus(akteur)));
}
