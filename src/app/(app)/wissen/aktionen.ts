"use server";

// Server Actions der eigenen Notizen im Bereich „Wissen“ (Paket „wissen“). Rechte prüft der Dienst.

import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { aendereWissenNotiz, legeWissenNotizAn, loescheWissenNotiz } from "@/server/dienste/wissen";

export async function legeWissenNotizAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => legeWissenNotizAn(akteur, formularDaten(daten))));
}

export async function aendereWissenNotizAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => aendereWissenNotiz(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))));
}

export async function loescheWissenNotizAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loescheWissenNotiz(akteur, text(daten, "id"))));
}
