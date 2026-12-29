// Offene Abrechnungsfristen der Nebenkostenabrechnung laden (Paket „steuer“: eine Stelle für die Anzeige im Dienst
// `nebenkostenFristen` und für den Erinnerungs-Anlass „nebenkosten“). Ohne Rechteprüfung – nur mit der Sicht der
// Person aufrufen, deren Rechte der Aufrufer geprüft hat. Regel: `src/lib/nebenkosten/fristen.ts`.

import { jahrVon } from "@/lib/belege/jahr";
import { offeneFrist, type OffeneFrist } from "@/lib/nebenkosten/fristen";
import { BESTAND_AN_WOHNUNG } from "@/server/access/bestand";
import { anWohnungBedingung, undBereich, type Sicht } from "@/server/access/sicht";
import { db } from "@/server/db";
import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";

export interface GeladeneFrist extends OffeneFrist {
  mietverhaeltnisId: string;
  mieter: string[];
  wohnung: { id: string; bezeichnung: string; wohnobjekt: string; wohnobjektId: string };
}

/** `mietverhaeltnisId`: nur dieses (Seite des Mietverhältnisses). */
export async function ladeOffeneFristen(sicht: Sicht, stichtag: Date, mietverhaeltnisId?: string): Promise<GeladeneFrist[]> {
  const jahr = jahrVon(stichtag) - 1;
  // großzügig vorfiltern (abweichende Zeiträume reichen ins Vorjahr); genau prüft `offeneFrist`
  const mvs = await db.mietverhaeltnis.findMany({
    where: undBereich(
      { id: mietverhaeltnisId, ...BESTAND_AN_WOHNUNG, beginn: { lte: new Date(Date.UTC(jahr, 11, 31)) }, OR: [{ ende: null }, { ende: { gte: new Date(Date.UTC(jahr - 1, 0, 1)) } }] },
      anWohnungBedingung(sicht),
    ),
    select: {
      id: true,
      beginn: true,
      ende: true,
      nebenkostenVorauszahlungCent: true,
      mietstufen: { select: { gueltigAb: true, kaltmieteCent: true, nebenkostenVorauszahlungCent: true } },
      mietkontoAnpassungen: { select: { monat: true, nebenkostenVorauszahlungCent: true } },
      mieter: { select: { name: true }, orderBy: MIETER_REIHENFOLGE },
      wohnung: { select: { id: true, bezeichnung: true, wohnobjekt: { select: { id: true, name: true } } } },
      abrechnungen: { where: { art: "NEBENKOSTEN", jahr }, select: { id: true, jahr: true, status: true, zeitraumVon: true, zeitraumBis: true, grundlage: { select: { zeitraumVon: true, zeitraumBis: true } } }, orderBy: { id: "asc" } },
    },
    orderBy: [{ beginn: "asc" }, { id: "asc" }],
  });
  const aus: GeladeneFrist[] = [];
  for (const mv of mvs) {
    const f = offeneFrist(mv, stichtag);
    if (!f) continue;
    aus.push({
      ...f,
      mietverhaeltnisId: mv.id,
      mieter: mv.mieter.map((m) => m.name),
      wohnung: { id: mv.wohnung.id, bezeichnung: mv.wohnung.bezeichnung, wohnobjekt: mv.wohnung.wohnobjekt.name, wohnobjektId: mv.wohnung.wohnobjekt.id },
    });
  }
  return aus;
}
