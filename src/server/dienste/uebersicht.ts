import { heute } from "@/lib/datum";
import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { aktuellBedingung } from "./gemeinsam";

/**
 * Kennzahlen der Übersicht: Wohnobjekte, Einheiten (alle Arten), davon vermietet, selbst genutzt und leer (wie
 * `nutzungAm`: ein laufendes Mietverhältnis geht vor), Summe Kaltmiete der aktuellen Mietverhältnisse.
 */
export async function ladeKennzahlen(akteur: Akteur) {
  verlangeLesen(akteur);
  const bedingung = aktuellBedingung(heute());
  const [wohnobjekte, wohnungen, vermietet, selbstGenutzt, summe] = await Promise.all([
    db.wohnobjekt.count(),
    db.wohnung.count(),
    db.wohnung.count({ where: { mietverhaeltnisse: { some: bedingung } } }),
    db.wohnung.count({ where: { selbstnutzungen: { some: bedingung }, mietverhaeltnisse: { none: bedingung } } }),
    db.mietverhaeltnis.aggregate({ where: bedingung, _sum: { kaltmieteCent: true } }),
  ]);
  return {
    wohnobjekte,
    wohnungen,
    vermietet,
    selbstGenutzt,
    leer: wohnungen - vermietet - selbstGenutzt,
    kaltmieteCent: summe._sum.kaltmieteCent ?? 0,
  };
}
