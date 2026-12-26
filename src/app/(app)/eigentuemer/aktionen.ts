"use server";

import { redirect } from "next/navigation";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { setzeBankverbindungAmOrt } from "@/server/dienste/bankverbindung";
import { setzeEigentumsanteile } from "@/server/dienste/eigentum";
import { aendereEigentuemer, legeEigentuemerAn, loescheEigentuemer } from "@/server/dienste/eigentuemer";
import { aendereVersandweg, legeVersandwegAn, loescheVersandweg, setzeObjektVersandweg } from "@/server/dienste/versandwege";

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

/** Abweichendes Konto für Mietzahlungen an Wohnobjekt oder Einheit (Paket „schreiben2“). */
export async function setzeBankverbindungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const ort = { wohnobjektId: text(daten, "wohnobjektId"), wohnungId: text(daten, "wohnungId") };
  return ergebnis(await fuehreAus((akteur) => setzeBankverbindungAmOrt(akteur, ort, text(daten, "baseVersion"), formularDaten(daten))));
}

const wegEingabe = (daten: FormData) => ({
  ...formularDaten(daten),
  // Ankreuzfelder: das versteckte „nein“ steht vorweg
  ...Object.fromEntries(["aktiv", "smtpPasswortEntfernen"].filter((n) => daten.has(n)).map((n) => [n, daten.getAll(n).includes("ja")])),
});

/** Versandwege eines Eigentümers (Paket „mailversand“). */
export async function legeVersandwegAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => legeVersandwegAn(akteur, text(daten, "eigentuemerId"), wegEingabe(daten))));
}

export async function aendereVersandwegAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => aendereVersandweg(akteur, text(daten, "id"), text(daten, "baseVersion"), wegEingabe(daten))));
}

export async function loescheVersandwegAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => loescheVersandweg(akteur, text(daten, "id"))));
}

/** Standard-Versandweg am Wohnobjekt; leer = keiner. */
export async function setzeObjektVersandwegAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => setzeObjektVersandweg(akteur, text(daten, "wohnobjektId"), text(daten, "baseVersion"), text(daten, "versandwegId") || null)));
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
