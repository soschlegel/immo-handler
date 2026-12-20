"use server";

import { redirect } from "next/navigation";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { ortPfad } from "@/lib/dokument-ort";
import { formularDaten } from "@/lib/formular-daten";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { aendereDokument, legeDokumentAn, loescheDokument, sendeDokumentAnKi } from "@/server/dienste/dokumente";
import { starteTexterkennung } from "@/server/dienste/texterkennung";

/** Upload: Datei aus dem Feld „datei“, Metadaten und Ort aus den übrigen Feldern. */
export async function legeDokumentAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const feld = daten.get("datei");
  const datei =
    feld instanceof File && feld.size > 0 ? { name: feld.name, inhalt: new Uint8Array(await feld.arrayBuffer()) } : null;
  return ergebnis(await fuehreAus((akteur) => legeDokumentAn(akteur, formularDaten(daten), datei)));
}

export async function aendereDokumentAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(
    await fuehreAus((akteur) => aendereDokument(akteur, text(daten, "id"), text(daten, "baseVersion"), formularDaten(daten))),
  );
}

export async function loescheDokumentAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => loescheDokument(akteur, text(daten, "id")));
  if (!a.ok) return a.ergebnis;
  redirect(a.wert.ort ? ortPfad(a.wert.ort) : "/");
}

export async function sendeAnKiAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => sendeDokumentAnKi(akteur, text(daten, "id"))));
}

export async function starteTexterkennungAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => starteTexterkennung(akteur, text(daten, "id"))));
}
