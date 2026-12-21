import { heute } from "@/lib/datum";
import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { BESTAND_AN_WOHNUNG, BESTAND_OBJEKT, BESTAND_WOHNUNG, und } from "@/server/access/bestand";
import { anWohnungBedingung, ladeSicht, undBereich, wohnobjektBedingung, wohnungBedingung } from "@/server/access/sicht";
import { db } from "@/server/db";
import { aktuellBedingung } from "./gemeinsam";

/**
 * Kennzahlen der Übersicht: Wohnobjekte, Einheiten (alle Arten), davon vermietet, selbst genutzt und leer (wie
 * `nutzungAm`: ein laufendes Mietverhältnis geht vor), Summe Kaltmiete der aktuellen Mietverhältnisse.
 */
export async function ladeKennzahlen(akteur: Akteur) {
  verlangeLesen(akteur);
  const bedingung = aktuellBedingung(heute());
  // Eingeschränkte Sicht (Paket „zugang“): nur Objekte (auch Hüllen) und Einheiten des Bereichs.
  const s = await ladeSicht(akteur);
  // Paket „kaufrechner“: nur Bestand (Kandidaten und verworfene Objekte zählen nicht).
  const einheiten = und(wohnungBedingung(s), BESTAND_WOHNUNG);
  const [wohnobjekte, wohnungen, vermietet, selbstGenutzt, summe] = await Promise.all([
    db.wohnobjekt.count({ where: und(wohnobjektBedingung(s), BESTAND_OBJEKT) }),
    db.wohnung.count({ where: einheiten }),
    db.wohnung.count({ where: undBereich({ mietverhaeltnisse: { some: bedingung } }, einheiten) }),
    db.wohnung.count({ where: undBereich({ selbstnutzungen: { some: bedingung }, mietverhaeltnisse: { none: bedingung } }, einheiten) }),
    db.mietverhaeltnis.aggregate({ where: undBereich({ ...bedingung, ...BESTAND_AN_WOHNUNG }, anWohnungBedingung(s)), _sum: { kaltmieteCent: true } }),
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
