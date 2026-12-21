"use server";

import { redirect } from "next/navigation";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { setzeEigentumsanteile } from "@/server/dienste/eigentum";
import { aendereEigentuemer, legeEigentuemerAn, loescheEigentuemer } from "@/server/dienste/eigentuemer";

export async function legeEigentuemerAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => legeEigentuemerAn(akteur, formularDaten(daten)));
  if (!a.ok) return a.ergebnis;
  redirect(`/eigentuemer/${a.wert.id}`);
}

export async function aendereEigentuemerAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) => aendereEigentuemer(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))),
  );
}

export async function loescheEigentuemerAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => loescheEigentuemer(akteur, text(daten, "id")));
  if (!a.ok) return a.ergebnis;
  redirect("/eigentuemer");
}

/** Alle Anteile eines Ortes zusammen (Dialog an Wohnobjekt bzw. Einheit). */
export async function setzeEigentumsanteileAktion(eingabe: {
  wohnobjektId?: string;
  wohnungId?: string;
  stand: string;
  anteile: { eigentuemerId: string; anteil: string }[];
}): Promise<AktionsErgebnis> {
  const ort = eingabe.wohnobjektId ? { wohnobjektId: eingabe.wohnobjektId } : { wohnungId: eingabe.wohnungId };
  return ergebnis(await fuehreAus((akteur) => setzeEigentumsanteile(akteur, ort, eingabe.stand, eingabe.anteile)));
}
