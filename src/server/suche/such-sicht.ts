// Eingeschränkte Sicht für die Abfragen der Suche und der Vorschläge.

import type { Akteur } from "@/server/access/regeln";
import { anWohnungBedingung, hausverwaltungBedingung, ladeSicht } from "@/server/access/sicht";
import { db } from "@/server/db";
import type { SuchSicht } from "./orte";

/** Eingeschränkte Sicht (Paket „zugang“) als Id-Listen für die Abfragen der Quellen; null = uneingeschränkt. */
export async function suchSicht(akteur: Akteur): Promise<SuchSicht | null> {
  const s = await ladeSicht(akteur);
  const b = s.bereich;
  if (!b) return null;
  const nurIds = (l: { id: string }[]) => l.map((x) => x.id);
  const [mvs, abrechnungen, hvs] = await Promise.all([
    db.mietverhaeltnis.findMany({ where: anWohnungBedingung(s), select: { id: true } }),
    db.abrechnung.findMany({ where: anWohnungBedingung(s), select: { id: true } }),
    db.hausverwaltung.findMany({ where: hausverwaltungBedingung(s), select: { id: true } }),
  ]);
  return {
    wohnobjekte: [...b.objekte.lesen],
    wohnungen: [...b.wohnungen.lesen],
    mietverhaeltnisse: nurIds(mvs),
    abrechnungen: nurIds(abrechnungen),
    hausverwaltungen: nurIds(hvs),
    huellen: [...b.huellen],
    eigentuemer: b.eigentuemerIds,
    nutzerId: s.nutzerId,
  };
}
