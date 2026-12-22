// Fristen der Nebenkostenabrechnung sichtbar machen (Paket „nebenkosten“): „Abrechnung JJJJ für … noch nicht
// versendet – Frist TT.MM.JJJJ“ für Mietverhältnisse im Bestand, die im abgelaufenen Jahr bestanden und eine
// Vorauszahlung schuldeten, ohne versendete oder erledigte Abrechnung dieses Jahres. Nur Anzeige, keine
// Benachrichtigung. Agent: auch ausgezogene Mieter (sie haben ebenso Anspruch auf eine Abrechnung).

import { kalenderjahr, vorauszahlungenVorschlag } from "@/lib/abrechnung";
import { heute } from "@/lib/datum";
import { abrechnungsFrist, type Frist } from "@/lib/nebenkosten/ergebnis";
import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { BESTAND_AN_WOHNUNG } from "@/server/access/bestand";
import { anWohnungBedingung, ladeSicht, undBereich } from "@/server/access/sicht";
import { db } from "@/server/db";

export interface NebenkostenFrist extends Frist {
  mietverhaeltnisId: string;
  jahr: number;
  mieter: string[];
  wohnung: { id: string; bezeichnung: string; wohnobjekt: string };
  /** vorhandener Entwurf (nicht versendet) */
  abrechnungId: string | null;
}

/** Offene Abrechnungen des abgelaufenen Jahres (Stichtag: Berliner Kalendertag), Frist zuerst. */
export async function nebenkostenFristen(akteur: Akteur, stichtag: Date = heute()): Promise<NebenkostenFrist[]> {
  verlangeLesen(akteur);
  const jahr = stichtag.getUTCFullYear() - 1;
  const z = kalenderjahr(jahr);
  const mvs = await db.mietverhaeltnis.findMany({
    where: undBereich(
      { ...BESTAND_AN_WOHNUNG, beginn: { lte: z.bis }, OR: [{ ende: null }, { ende: { gte: z.von } }] },
      anWohnungBedingung(await ladeSicht(akteur)),
    ),
    select: {
      id: true,
      beginn: true,
      ende: true,
      nebenkostenVorauszahlungCent: true,
      mietstufen: { select: { gueltigAb: true, kaltmieteCent: true, nebenkostenVorauszahlungCent: true } },
      mietkontoAnpassungen: { select: { monat: true, nebenkostenVorauszahlungCent: true } },
      mieter: { select: { name: true }, orderBy: { erstelltAm: "asc" } },
      wohnung: { select: { id: true, bezeichnung: true, wohnobjekt: { select: { name: true } } } },
      abrechnungen: { where: { art: "NEBENKOSTEN", jahr }, select: { id: true, status: true } },
    },
    orderBy: [{ beginn: "asc" }, { id: "asc" }],
  });
  const aus: NebenkostenFrist[] = [];
  for (const mv of mvs) {
    if (mv.abrechnungen.some((a) => a.status === "VERSENDET" || a.status === "ERLEDIGT")) continue;
    if (vorauszahlungenVorschlag(mv, z) <= 0) continue;
    aus.push({
      ...abrechnungsFrist(z.bis, stichtag),
      mietverhaeltnisId: mv.id,
      jahr,
      mieter: mv.mieter.map((m) => m.name),
      wohnung: { id: mv.wohnung.id, bezeichnung: mv.wohnung.bezeichnung, wohnobjekt: mv.wohnung.wohnobjekt.name },
      abrechnungId: mv.abrechnungen[0]?.id ?? null,
    });
  }
  return aus;
}
