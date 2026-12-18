"use server";

// Server Actions der Finanzen (Darlehen, Grundsteuer, Buchungen). Rechte prüfen die Dienste; der Ort kommt beim
// Anlegen aus dem Formular (`ort` bzw. versteckte Felder) und ist danach fest.

import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { aendereBuchung, legeBuchungAn, loescheBuchung } from "@/server/dienste/buchungen";
import { aendereDarlehen, legeDarlehenAn, loescheDarlehen } from "@/server/dienste/darlehen";
import { aendereGrundsteuer, legeGrundsteuerAn, loescheGrundsteuer } from "@/server/dienste/grundsteuer";

export async function legeDarlehenAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => legeDarlehenAn(akteur, formularDaten(daten))));
}

export async function aendereDarlehenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) => aendereDarlehen(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))),
  );
}

export async function loescheDarlehenAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loescheDarlehen(akteur, text(daten, "id"))));
}

export async function legeGrundsteuerAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => legeGrundsteuerAn(akteur, formularDaten(daten))));
}

export async function aendereGrundsteuerAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) => aendereGrundsteuer(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))),
  );
}

export async function loescheGrundsteuerAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loescheGrundsteuer(akteur, text(daten, "id"))));
}

export async function legeBuchungAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => legeBuchungAn(akteur, formularDaten(daten))));
}

export async function aendereBuchungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) => aendereBuchung(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))),
  );
}

export async function loescheBuchungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loescheBuchung(akteur, text(daten, "id"))));
}
