// Gemeinsamer Teil der Dateiansichten von Verwaltung (datei-ansicht.ts) und Mietern (datei-ansicht-mieter.ts).

import { notFound } from "next/navigation";
import { NichtGefundenFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";

export type AngabenLaden = (akteur: Akteur, ids: readonly string[]) => Promise<{ dateiname: string; mimeTyp: string }>;

export async function angabenOder404(angaben: Record<string, AngabenLaden>, akteur: Akteur, art: string, ids: readonly string[]) {
  try {
    const { dateiname, mimeTyp } = await angaben[art](akteur, ids);
    return { dateiname, mimeTyp };
  } catch (fehler) {
    if (fehler instanceof NichtGefundenFehler || fehler instanceof VerbotenFehler) notFound();
    throw fehler;
  }
}
