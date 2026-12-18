"use server";

import { redirect } from "next/navigation";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { aendereHausverwaltung, legeHausverwaltungAn, loescheHausverwaltung } from "@/server/dienste/hausverwaltungen";

export async function legeHausverwaltungAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => legeHausverwaltungAn(akteur, formularDaten(daten)));
  if (!a.ok) return a.ergebnis;
  redirect(`/hausverwaltungen/${a.wert.id}`);
}

export async function aendereHausverwaltungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) =>
      aendereHausverwaltung(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten)),
    ),
  );
}

export async function loescheHausverwaltungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => loescheHausverwaltung(akteur, text(daten, "id")));
  if (!a.ok) return a.ergebnis;
  redirect("/hausverwaltungen");
}
