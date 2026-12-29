// Vorbelegungen und Anzeige-Helfer der Verträge (Namen wie in src/server/dienste/aufgaben-schemata.ts).

import { einheitAbschnittHref } from "@/lib/einheit-reiter";
import { objektAbschnittHref } from "@/lib/objekt-reiter";
import type { AuswahlOption } from "@/components/ui/auswahl";
import { datumZuEingabe } from "@/lib/datum";
import { centZuEingabe } from "@/lib/geld";
import { VERTRAGS_KATEGORIE_BEZEICHNUNG, VERTRAGS_KATEGORIEN } from "@/lib/vertraege";

export const KATEGORIE_OPTIONEN: AuswahlOption[] = VERTRAGS_KATEGORIEN.map((k) => ({ wert: k, text: VERTRAGS_KATEGORIE_BEZEICHNUNG[k] }));

export function vertragWerte(v: {
  kategorie: string;
  name: string;
  anbieter: string | null;
  vertragsnummer: string | null;
  beginn: Date | null;
  ende: Date | null;
  kuendigungsfristMonate: number | null;
  verlaengerungMonate: number | null;
  jahreskostenCent: number | null;
  umlagefaehig: boolean;
  sollWeiterlaufen: boolean;
  notiz: string | null;
  dokumentId: string | null;
}): Record<string, string> {
  return {
    kategorie: v.kategorie,
    name: v.name,
    anbieter: v.anbieter ?? "",
    vertragsnummer: v.vertragsnummer ?? "",
    beginn: datumZuEingabe(v.beginn),
    ende: datumZuEingabe(v.ende),
    kuendigungsfristMonate: v.kuendigungsfristMonate === null ? "" : String(v.kuendigungsfristMonate),
    verlaengerungMonate: v.verlaengerungMonate === null ? "" : String(v.verlaengerungMonate),
    jahreskosten: centZuEingabe(v.jahreskostenCent),
    umlagefaehig: v.umlagefaehig ? "ja" : "nein",
    sollWeiterlaufen: v.sollWeiterlaufen ? "ja" : "nein",
    notiz: v.notiz ?? "",
    dokumentId: v.dokumentId ?? "",
  };
}

/** Ort eines Vertrags als Text; ohne Ort „übergreifend“. */
export function vertragsOrtText(v: {
  wohnobjekt: { name: string } | null;
  wohnung: { bezeichnung: string; wohnobjekt: { name: string } } | null;
}): string {
  if (v.wohnung) return `${v.wohnung.wohnobjekt.name} · ${v.wohnung.bezeichnung}`;
  if (v.wohnobjekt) return `${v.wohnobjekt.name} (am Objekt)`;
  return "übergreifend";
}

export function vertragsOrtHref(v: { wohnobjektId: string | null; wohnungId: string | null }): string | null {
  if (v.wohnungId) return einheitAbschnittHref(v.wohnungId, "vertraege");
  if (v.wohnobjektId) return objektAbschnittHref(v.wohnobjektId, "vertraege");
  return null;
}

/** „12 Monate“ bzw. „1 Monat“ */
export function monateText(n: number): string {
  return `${n} ${n === 1 ? "Monat" : "Monate"}`;
}
