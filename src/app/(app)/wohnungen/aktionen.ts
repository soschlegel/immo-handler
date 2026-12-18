"use server";

import { redirect } from "next/navigation";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { aendereWohnung, legeWohnungAn, loescheWohnung } from "@/server/dienste/wohnungen";

/** Legt eine Wohnung im Wohnobjekt `wohnobjektId` an; die Seite des Wohnobjekts bleibt offen. */
export async function legeWohnungAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => legeWohnungAn(akteur, text(daten, "wohnobjektId"), formularDaten(daten))));
}

/** Ändert nur die Felder, die das Formular mitschickt (Stammdaten oder Kauf). */
export async function aendereWohnungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) =>
      aendereWohnung(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten)),
    ),
  );
}

export async function loescheWohnungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => loescheWohnung(akteur, text(daten, "id")));
  if (!a.ok) return a.ergebnis;
  redirect(`/wohnobjekte/${a.wert.wohnobjektId}`);
}
