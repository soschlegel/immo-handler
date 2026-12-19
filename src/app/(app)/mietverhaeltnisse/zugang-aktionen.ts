"use server";

import type { AktionsErgebnis } from "@/components/formular/typen";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import {
  entferneMieterZugang,
  entsperreMieterZugang,
  erzeugeMieterEinladung,
  sperreMieterZugang,
} from "@/server/dienste/mieter-zugang";

/** Ergebnis des Erzeugens: Der Link (Pfad mit Token) steht nur in dieser einen Antwort. */
export type LinkErgebnis = AktionsErgebnis | { status: "link"; pfad: string; laeuftAbAm: number; email: string };

export async function erzeugeEinladungAktion(_: LinkErgebnis, daten: FormData): Promise<LinkErgebnis> {
  const zweitenFaktorEntfernen = text(daten, "zweitenFaktorEntfernen") === "ja";
  const a = await fuehreAus((akteur) => erzeugeMieterEinladung(akteur, text(daten, "mieterId"), { zweitenFaktorEntfernen }));
  if (!a.ok) return a.ergebnis;
  return { status: "link", pfad: a.wert.pfad, laeuftAbAm: a.wert.laeuftAbAm.getTime(), email: a.wert.email };
}

export async function sperreZugangAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => sperreMieterZugang(akteur, text(daten, "mieterId"))));
}

export async function entsperreZugangAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => entsperreMieterZugang(akteur, text(daten, "mieterId"))));
}

export async function entferneZugangAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => entferneMieterZugang(akteur, text(daten, "mieterId"))));
}
