"use server";

import type { AktionsErgebnis } from "@/components/formular/typen";
import { mieterAdresse } from "@/lib/mieter-image";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import { erzeugeMieterAnsicht } from "@/server/dienste/mieteransicht";
import {
  entferneMieterZugang,
  entsperreMieterZugang,
  erzeugeMieterEinladung,
  setzeZweitenFaktorZurueck,
  sperreMieterZugang,
} from "@/server/dienste/mieter-zugang";

/** Ergebnis des Erzeugens: Der Link (Pfad mit Token) steht nur in dieser einen Antwort. `basis`: Mieter-Adresse, null = diese Adresse. */
export type LinkErgebnis = AktionsErgebnis | { status: "link"; basis: string | null; pfad: string; laeuftAbAm: number; email: string };

export async function erzeugeEinladungAktion(_: LinkErgebnis, daten: FormData): Promise<LinkErgebnis> {
  const zweitenFaktorEntfernen = text(daten, "zweitenFaktorEntfernen") === "ja";
  const a = await fuehreAus((akteur) => erzeugeMieterEinladung(akteur, text(daten, "mieterId"), { zweitenFaktorEntfernen }));
  if (!a.ok) return a.ergebnis;
  return { status: "link", basis: mieterAdresse(), pfad: a.wert.pfad, laeuftAbAm: a.wert.laeuftAbAm.getTime(), email: a.wert.email };
}

/** Link „Mieterbereich ansehen“ (einmalig, 15 Minuten); der Aufrufer zeigt ihn als gewöhnlichen Verweis. */
export type AnsichtErgebnis = AktionsErgebnis | { status: "ansicht"; url: string; laeuftAbAm: number };

export async function erzeugeAnsichtAktion(_: AnsichtErgebnis, daten: FormData): Promise<AnsichtErgebnis> {
  const a = await fuehreAus((akteur) => erzeugeMieterAnsicht(akteur, text(daten, "mieterId")));
  return a.ok ? { status: "ansicht", url: a.wert.url, laeuftAbAm: a.wert.laeuftAbAm.getTime() } : a.ergebnis;
}

export async function setzeZweitenFaktorZurueckAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => setzeZweitenFaktorZurueck(akteur, text(daten, "mieterId"))));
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
