"use server";

// Server Actions für Zähler und Zählerstände. Rechte prüfen die Dienste; der Ort eines Zählers kommt beim Anlegen
// aus dem Formular (`ort` = „wohnung:id“ bzw. „wohnobjekt:id“) und ist danach fest.

import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { aendereZaehler, legeZaehlerAn, loescheZaehler } from "@/server/dienste/zaehler";
import { aendereZaehlerstand, legeZaehlerstandAn, loescheZaehlerstand } from "@/server/dienste/zaehlerstaende";

export async function legeZaehlerAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => legeZaehlerAn(akteur, formularDaten(daten))));
}

export async function aendereZaehlerAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) => aendereZaehler(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))),
  );
}

export async function loescheZaehlerAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loescheZaehler(akteur, text(daten, "id"))));
}

export async function legeZaehlerstandAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => legeZaehlerstandAn(akteur, text(daten, "zaehlerId"), formularDaten(daten))));
}

export async function aendereZaehlerstandAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) => aendereZaehlerstand(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))),
  );
}

export async function loescheZaehlerstandAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loescheZaehlerstand(akteur, text(daten, "id"))));
}
