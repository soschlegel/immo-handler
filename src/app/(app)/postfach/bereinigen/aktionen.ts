"use server";

import type { BereinigungsErgebnis } from "@/components/emails/bereinigung-auswahl";
import { fuehreAus, text } from "@/server/aktion";
import { bereinigeDokumente } from "@/server/dienste/mail-bereinigung";

/** Löscht die ausgewählten Kandidaten (nur ADMIN; prüft der Dienst). */
export async function bereinigeAktion(_: BereinigungsErgebnis, daten: FormData): Promise<BereinigungsErgebnis> {
  const ids = daten.getAll("ids").filter((x): x is string => typeof x === "string");
  const a = await fuehreAus((akteur) => bereinigeDokumente(akteur, { art: text(daten, "art"), ids }));
  if (!a.ok) return a.ergebnis.status === "fehler" ? { status: "fehler", meldung: a.ergebnis.meldung } : { status: "start" };
  const { geloescht, uebersprungen } = a.wert;
  return {
    status: "ok",
    text:
      `${geloescht} gelöscht.` +
      (uebersprungen ? ` ${uebersprungen} übersprungen (inzwischen verwendet, bearbeitet oder schon gelöscht).` : ""),
  };
}
