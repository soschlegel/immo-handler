"use server";

// Server Actions für Mietvertragsentwürfe. Rechte prüfen die Dienste (ab EDITOR, nur Web-Sitzung).

import { redirect } from "next/navigation";
import type { AktionsErgebnis } from "@/components/formular/typen";
import { ergebnis, fuehreAus, text } from "@/server/aktion";
import {
  aendereMietvertragsentwurf,
  erzeugeMietvertrag,
  kopiereMietvertragsentwurf,
  legeMietvertragsentwurfAn,
  verwerfeMietvertragsentwurf,
} from "@/server/dienste/mietvertraege";

/** Neuer Entwurf am Mietverhältnis; öffnet danach das Formular. */
export async function legeMietvertragsentwurfAnAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => legeMietvertragsentwurfAn(akteur, text(daten, "mietverhaeltnisId")));
  if (!a.ok) return a.ergebnis;
  redirect(`/mietvertraege/${a.wert.id}`);
}

export type SpeichernErgebnis = AktionsErgebnis | { status: "gespeichert"; version: number; zeitpunkt: number };

/** Zwischenspeichern (auch unvollständig). Liefert die neue Version für das nächste Speichern. */
export async function speichereMietvertragsentwurfAktion(id: string, baseVersion: number, angaben: string): Promise<SpeichernErgebnis> {
  const a = await fuehreAus((akteur) => aendereMietvertragsentwurf(akteur, id, baseVersion, { angaben }));
  if (!a.ok) return a.ergebnis;
  return { status: "gespeichert", version: a.wert.version, zeitpunkt: Date.now() };
}

/** Erzeugt den Vertrag aus dem gespeicherten Stand. */
export async function erzeugeMietvertragAktion(id: string, baseVersion: number): Promise<AktionsErgebnis> {
  return ergebnis(await fuehreAus((akteur) => erzeugeMietvertrag(akteur, id, baseVersion)));
}

export async function kopiereMietvertragsentwurfAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => kopiereMietvertragsentwurf(akteur, text(daten, "id")));
  if (!a.ok) return a.ergebnis;
  redirect(`/mietvertraege/${a.wert.id}`);
}

export async function verwerfeMietvertragsentwurfAktion(_: AktionsErgebnis, daten: FormData): Promise<AktionsErgebnis> {
  const a = await fuehreAus((akteur) => verwerfeMietvertragsentwurf(akteur, text(daten, "id")));
  if (!a.ok) return a.ergebnis;
  redirect(`/mietverhaeltnisse/${a.wert.mietverhaeltnisId}`);
}
