// Mietkonto im Mieterbereich (Paket „mietkonto“, Regel 8 des Eigentümers): Nur wenn die Verwaltung „Mietkonto für
// Mieter sichtbar“ am Mietverhältnis eingeschaltet hat (Vorgabe aus), sieht der Mieter Fälliges, Gezahltes und den
// Saldo seines eigenen Mietverhältnisses – nur lesend. Sonst 404 wie Fremdes. Ohne Notizen: kein Grund einer
// Monats-Anpassung, keine Beschreibung der Buchungen, kein Anfangssaldo-Vermerk.

import { NichtGefundenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { istEingangFuerMieter } from "@/lib/mieter-eingang";
import { SCHONFRIST_VORGABE } from "@/lib/mietkonto/verrechnung";
import { db } from "@/server/db";
import { leseMieterImageAngaben } from "@/server/mieter-image-angaben";
import { ladeMietkonten } from "@/server/mietkonto/laden";
import { erlaubteMietverhaeltnisse } from "./mieterportal";

const UNBEKANNT = "Nicht gefunden.";

export async function holeMeinMietkonto(akteur: Akteur, mietverhaeltnisId: string) {
  const erlaubt = await erlaubteMietverhaeltnisse(akteur);
  if (!erlaubt.includes(mietverhaeltnisId)) throw new NichtGefundenFehler(UNBEKANNT);
  const mv = await db.mietverhaeltnis.findFirst({ where: { id: mietverhaeltnisId, mietkontoFuerMieter: true }, select: { id: true } });
  if (!mv) throw new NichtGefundenFehler(UNBEKANNT);
  // Der Eingang der Mieter liest die Einstellungen nicht selbst (src/server/mieter-image-angaben.ts).
  const schonfristTage = istEingangFuerMieter() ? ((await leseMieterImageAngaben())?.schonfristTage ?? SCHONFRIST_VORGABE) : undefined;
  const konto = (await ladeMietkonten([mietverhaeltnisId], { schonfristTage, fuerMieter: true })).get(mietverhaeltnisId);
  if (!konto) throw new NichtGefundenFehler(UNBEKANNT);
  return {
    saldoCent: konto.saldoCent,
    rueckstandCent: konto.rueckstandCent,
    rueckstandSeit: konto.rueckstandSeit,
    nichtFaelligCent: konto.nichtFaelligCent,
    kontoAb: konto.kontoAb,
    /** Paket „einstieg2“: gesetzter Startpunkt („Konto geführt ab“); null = ab Mietbeginn */
    kontoGefuehrtAb: konto.grundlage.kontoAb ? konto.kontoAb : null,
    posten: konto.posten.map((p) => ({
      schluessel: p.schluessel,
      art: p.art,
      jahr: p.jahr ?? null,
      monat0: p.monat0 ?? null,
      abrechnungsJahr: p.abrechnungsJahr ?? null,
      betragCent: p.betragCent,
      gezahltCent: p.gezahltCent,
      offenCent: p.offenCent,
      faelligAm: p.faelligAm,
      zustand: p.zustand,
      faellig: p.faellig,
      rueckstaendig: p.rueckstaendig,
      angepasst: Boolean(p.anpassung),
      erledigt: p.erledigt ?? false,
      anteilig: p.anteilig ?? null,
    })),
    zahlungen: konto.zahlungen.filter((z) => !z.vorKonto).map((z) => ({ datum: z.datum, betragCent: z.betragCent, kategorie: z.kategorie })),
  };
}
