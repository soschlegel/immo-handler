"use server";

import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { ordneEingangZu, verwerfeEingang } from "@/server/dienste/eingang";

/** Zuordnen: Ort, Titel, Kategorie, Datum, Rolle (bei Abrechnung) → Dokument; der Eintrag verschwindet. */
export async function ordneZuAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => ordneEingangZu(akteur, text(daten, "id"), formularDaten(daten))));
}

export async function verwerfeAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => verwerfeEingang(akteur, text(daten, "id"))));
}
