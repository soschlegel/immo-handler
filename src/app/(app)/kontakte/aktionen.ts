"use server";

// Server Actions der Kontakte (keine eigene Seite: Kontakte stehen am Wohnobjekt und am Mietverhältnis).
// Rechte prüft der Dienst; der Ort kommt beim Anlegen aus versteckten Feldern und ist danach fest.

import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { aendereKontakt, legeKontaktAn, loescheKontakt } from "@/server/dienste/kontakte";

export async function legeKontaktAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => legeKontaktAn(akteur, formularDaten(daten))));
}

export async function aendereKontaktAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) => aendereKontakt(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))),
  );
}

export async function loescheKontaktAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loescheKontakt(akteur, text(daten, "id"))));
}
