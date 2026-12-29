"use server";

// Server Actions der Verträge. Rechte prüfen die Dienste; der Ort kommt beim Anlegen aus dem Formular (`ort`,
// leer = übergreifend) und ist danach fest.

import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { aendereVertrag, legeVertragAn, loescheVertrag } from "@/server/dienste/vertraege";
import { setzeVertragsEntscheidung } from "@/server/dienste/vertrag-entscheidung";

export async function legeVertragAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => legeVertragAn(akteur, formularDaten(daten))));
}

export async function aendereVertragAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) => aendereVertrag(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))),
  );
}

/** „Soll weiterlaufen“ oder „Diesmal nicht kündigen“ setzen bzw. aufheben (Paket „weiterlaufen“). */
export async function setzeVertragsEntscheidungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) => setzeVertragsEntscheidung(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))),
  );
}

export async function loescheVertragAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loescheVertrag(akteur, text(daten, "id"))));
}
