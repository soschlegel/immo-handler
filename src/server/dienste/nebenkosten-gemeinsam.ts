// Gemeinsame Hilfen der Nebenkosten-Dienste (Paket „nebenkosten“): Bearbeitbarkeit, Version, Ergebnis neu rechnen,
// Plan anwenden. Nur innerhalb der Dienste aufrufen; Rechte und AuditLog liegen beim Aufrufer.

import { co2AnteilWirksam, ergebnisVorschlag, summenAusPosten } from "@/lib/abrechnung";
import { vorauszahlungNach } from "@/lib/nebenkosten/ergebnis";
import { anteilCent } from "@/lib/nebenkosten/teilen";
import { RegelFehler } from "@/server/access/fehler";
import { type Tx } from "@/server/db";
import { pruefeAktualisiert } from "./gemeinsam";
import { ladeNebenkostenKontext } from "./nebenkosten-kontext";
import { postenZuDaten, type GeplanterPosten } from "./nebenkosten-plan";
export const UNBEKANNT = "Diese Abrechnung gibt es nicht.";
export const MV_UNBEKANNT = "Dieses Mietverhältnis gibt es nicht.";
export const MELDUNG_VERSENDET = "Versendete und erledigte Abrechnungen bleiben unverändert. Für Änderungen den Status zurücksetzen.";
export const MELDUNG_NUR_NEBENKOSTEN = "Das gibt es nur bei Nebenkostenabrechnungen an einen Mieter.";

// ---------------------------------------------------------------------------------------------------------------
// Hilfen
// ---------------------------------------------------------------------------------------------------------------

export function pruefeBearbeitbar(a: { art: string; status: string; mietverhaeltnisId: string | null }) {
  if (a.art !== "NEBENKOSTEN" || !a.mietverhaeltnisId) throw new RegelFehler(MELDUNG_NUR_NEBENKOSTEN);
  if (a.status === "VERSENDET" || a.status === "ERLEDIGT") throw new RegelFehler(MELDUNG_VERSENDET);
}

/** Erhöht die Version der Abrechnung (Konflikt → 409), bevor Posten geändert werden. */
export async function nimmVersion(tx: Tx, id: string, version: number) {
  const { count } = await tx.abrechnung.updateMany({ where: { id, version }, data: { version: { increment: 1 } } });
  await pruefeAktualisiert(count, () => tx.abrechnung.findUnique({ where: { id } }), UNBEKANNT);
}

/** Summen aus allen Posten, Vorauszahlungen nach der gewählten Grundlage und Ergebnis neu (Regel 2 in `ergebnis.ts`). */
export async function rechneErgebnisNeu(tx: Tx, id: string) {
  const k = await ladeNebenkostenKontext(tx, id);
  const summen = summenAusPosten(k.a.posten);
  const grundlage = k.a.vorauszahlungGrundlage;
  const vorauszahlungenCent =
    grundlage && grundlage !== "EIGEN" && k.vorauszahlung ? vorauszahlungNach(grundlage, k.vorauszahlung, null) : k.a.vorauszahlungenCent;
  const co2 = co2AnteilWirksam({ ...k.a, co2AnteilVermieterProzent: k.a.co2AnteilVermieterProzent?.toString() ?? null });
  const ergebnisCent = ergebnisVorschlag("NEBENKOSTEN", { ...summen, vorauszahlungenCent, co2AnteilVermieterCent: co2 });
  await tx.abrechnung.update({ where: { id }, data: { ...summen, vorauszahlungenCent, ergebnisCent } });
}

export async function naechsteReihenfolge(tx: Tx, abrechnungId: string) {
  const letzte = await tx.abrechnungsposten.aggregate({ where: { abrechnungId }, _max: { reihenfolge: true } });
  return (letzte._max.reihenfolge ?? -1) + 1;
}

export async function wendePlanAn(tx: Tx, abrechnungId: string, plan: readonly GeplanterPosten[]) {
  let reihenfolge = await naechsteReihenfolge(tx, abrechnungId);
  let geaendert = 0;
  for (const x of plan) {
    if (x.postenId) {
      if (x.bisherCent === x.daten.betragCent && x.daten.hauskostenpostenId === undefined && x.daten.grundlagePostenId === undefined && x.daten.buchungId === undefined) continue;
      await tx.abrechnungsposten.update({ where: { id: x.postenId }, data: { ...postenZuDaten(x.daten), version: { increment: 1 } } });
    } else {
      await tx.abrechnungsposten.create({ data: { ...postenZuDaten(x.daten), abrechnungId, reihenfolge: reihenfolge++ } });
    }
    geaendert++;
  }
  return geaendert;
}

export function lohnTeil(lohn: number | null, teil: number, ganz: number): number | null {
  if (lohn === null || ganz <= 0) return lohn === null ? null : 0;
  return anteilCent(lohn, teil, ganz);
}
