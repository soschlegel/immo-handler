"use server";

// Server Actions der Aufgaben. Rechte prüfen die Dienste; der Ort kommt beim Anlegen aus dem Formular (`ort`) und
// ist danach fest.

import { redirect } from "next/navigation";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { aendereAufgabe, legeAufgabeAn, loescheAufgabe, setzeAufgabenStatus } from "@/server/dienste/aufgaben";

export async function legeAufgabeAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => legeAufgabeAn(akteur, formularDaten(daten))));
}

export async function aendereAufgabeAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) => aendereAufgabe(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))),
  );
}

export async function setzeAufgabenStatusAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) => setzeAufgabenStatus(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))),
  );
}

export async function loescheAufgabeAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loescheAufgabe(akteur, text(daten, "id"))));
}

/** Löschen auf der Seite der Aufgabe: Sie gibt es danach nicht mehr. */
export async function loescheUndZurListeAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => loescheAufgabe(akteur, text(daten, "id")));
  if (!a.ok) return a.ergebnis;
  redirect("/aufgaben");
}
