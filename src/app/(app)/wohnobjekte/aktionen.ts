"use server";

import { redirect } from "next/navigation";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { aendereWohnobjekt, legeHausAn, legeWohnobjektAn, loescheWohnobjekt } from "@/server/dienste/wohnobjekte";

export async function legeWohnobjektAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => legeWohnobjektAn(akteur, formularDaten(daten)));
  if (!a.ok) return a.ergebnis;
  redirect(`/wohnobjekte/${a.wert.id}`);
}

/** Selbstständiges Haus in einem Schritt; danach die Seite des Hauses. */
export async function legeHausAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => legeHausAn(akteur, formularDaten(daten)));
  if (!a.ok) return a.ergebnis;
  redirect(`/wohnungen/${a.wert.wohnung.id}`);
}

export async function aendereWohnobjektAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) =>
      aendereWohnobjekt(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten)),
    ),
  );
}

export async function loescheWohnobjektAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => loescheWohnobjekt(akteur, text(daten, "id")));
  if (!a.ok) return a.ergebnis;
  redirect("/wohnobjekte");
}
