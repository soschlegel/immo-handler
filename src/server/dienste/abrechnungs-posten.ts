// Posten einer Abrechnung beim Ändern per Id abgleichen (Paket „Abrechnungsteile“). Nur innerhalb einer
// Transaktion der Abrechnungs-Dienste aufrufen; Rechte und AuditLog prüft bzw. schreibt der Aufrufer.

import { EingabeFehler, RegelFehler } from "@/server/access/fehler";
import type { Tx } from "@/server/db";
import type { AbrechnungDaten } from "./dokument-schemata";

export const MELDUNG_HERKUNFT = "Die Herkunft muss ein Dokument dieser Abrechnung sein.";

type Angaben = Pick<
  AbrechnungDaten["posten"][number],
  "kostenart" | "umlageschluessel" | "gesamtbetrag" | "anteilZaehler" | "anteilNenner" | "aufteilung" | "zeitZaehler" | "zeitNenner" | "aufteilungVermerk" | "mengenEinheit"
>;
type AngabenAlt = {
  kostenart: number | null;
  umlageschluessel: string | null;
  gesamtbetragCent: number | null;
  anteilZaehler: { toString(): string } | null;
  anteilNenner: { toString(): string } | null;
  aufteilung: string | null;
  zeitZaehler: { toString(): string } | null;
  zeitNenner: { toString(): string } | null;
  aufteilungVermerk: string | null;
  mengenEinheit: string | null;
  zeitEinheit: string | null;
};

const zahlAus = (d: { toString(): string } | null | undefined) => (d === null || d === undefined ? null : Number(d.toString()));

/**
 * Paket „nebenkosten“: strukturierte Angaben eines Postens. Fehlt eine Angabe (undefined), bleibt der gespeicherte Wert;
 * neue Posten ohne Angabe bleiben ohne (ältere Aufrufe und Formulare gelten unverändert).
 */
export function angabenAus(p: Angaben, alt: AngabenAlt | null) {
  // Die Einheit des Verbrauchs kommt nur aus dem Zähler; wird der Zeitanteil von Hand gesetzt, entfällt sie.
  const zeitNeu =
    (p.zeitZaehler !== undefined && p.zeitZaehler !== zahlAus(alt?.zeitZaehler)) || (p.zeitNenner !== undefined && p.zeitNenner !== zahlAus(alt?.zeitNenner)) || (p.aufteilung !== undefined && p.aufteilung !== (alt?.aufteilung ?? null));
  const w = <T>(neu: T | null | undefined, vorher: T | null) => (neu === undefined ? vorher : neu);
  return {
    kostenart: w(p.kostenart, alt?.kostenart ?? null),
    umlageschluessel: w(p.umlageschluessel, (alt?.umlageschluessel as Angaben["umlageschluessel"]) ?? null),
    gesamtbetragCent: w(p.gesamtbetrag, alt?.gesamtbetragCent ?? null),
    anteilZaehler: w(p.anteilZaehler, zahlAus(alt?.anteilZaehler)),
    anteilNenner: w(p.anteilNenner, zahlAus(alt?.anteilNenner)),
    aufteilung: w(p.aufteilung, (alt?.aufteilung as Angaben["aufteilung"]) ?? null),
    zeitZaehler: w(p.zeitZaehler, zahlAus(alt?.zeitZaehler)),
    zeitNenner: w(p.zeitNenner, zahlAus(alt?.zeitNenner)),
    aufteilungVermerk: w(p.aufteilungVermerk, alt?.aufteilungVermerk ?? null),
    mengenEinheit: w(p.mengenEinheit, alt?.mengenEinheit ?? null),
    zeitEinheit: zeitNeu ? null : (alt?.zeitEinheit ?? null),
  };
}

/**
 * Plan des Abgleichs (schreibt nichts): je Eingabe-Posten die neuen Daten und ob sich etwas ändert, dazu die entfernten.
 * `inhaltGeaendert` lässt die Reihenfolge-Nummer außen vor (ältere Posten sind nicht lückenlos nummeriert); feste
 * Abrechnungen vergleichen damit (Paket „sperre2“).
 */
async function planePosten(tx: Tx, abrechnungId: string, eingabe: AbrechnungDaten["posten"]) {
  const vorhandene = await tx.abrechnungsposten.findMany({ where: { abrechnungId }, orderBy: [{ reihenfolge: "asc" }, { erstelltAm: "asc" }] });
  const dokumente = await tx.dokument.findMany({ where: { abrechnungId }, select: { id: true } });
  const nachId = new Map(vorhandene.map((p) => [p.id, p]));
  const eigeneDokumente = new Set(dokumente.map((d) => d.id));
  const behalten = new Set<string>();

  const plan = eingabe.map((p, i) => {
    if (p.id && (!nachId.has(p.id) || behalten.has(p.id))) {
      throw new RegelFehler("Ein Posten gehört nicht zu dieser Abrechnung. Bitte die Seite neu laden.");
    }
    if (p.id) behalten.add(p.id);
    let dokumentId: string | null;
    if (p.dokumentId === undefined) dokumentId = p.id ? nachId.get(p.id)!.dokumentId : null;
    else dokumentId = p.dokumentId || null;
    if (dokumentId && !eigeneDokumente.has(dokumentId)) {
      throw new EingabeFehler({ [`posten.${i}.dokumentId`]: MELDUNG_HERKUNFT });
    }
    // § 35a: fehlt die Angabe, bleibt der gespeicherte Wert; ohne Kennzeichen kein Lohnanteil.
    const alt = p.id ? nachId.get(p.id)! : null;
    const steuerermaessigung = p.steuerermaessigung === undefined ? (alt?.steuerermaessigung ?? null) : p.steuerermaessigung;
    const lohn = p.lohnanteil === undefined ? (alt?.lohnanteilCent ?? null) : p.lohnanteil;
    const daten = {
      bezeichnung: p.bezeichnung,
      betragCent: p.betrag!,
      umlagefaehig: p.umlagefaehig,
      schluessel: p.schluessel,
      reihenfolge: i,
      dokumentId,
      steuerermaessigung,
      lohnanteilCent: steuerermaessigung ? lohn : null,
      ...angabenAus(p, alt),
    };
    const anders = (k: keyof typeof daten) => String(alt?.[k] ?? "") !== String(daten[k] ?? "");
    const felder = Object.keys(daten) as (keyof typeof daten)[];
    return { id: p.id, daten, geaendert: felder.some(anders), inhaltGeaendert: felder.some((k) => k !== "reihenfolge" && anders(k)) };
  });
  return { vorhandene, behalten, plan };
}

/** Paket „sperre2“: Ändert die Eingabe die gespeicherten Posten (Inhalt, Anzahl oder Reihenfolge)? */
export async function postenGeaendert(tx: Tx, abrechnungId: string, eingabe: AbrechnungDaten["posten"]): Promise<boolean> {
  const { vorhandene, plan } = await planePosten(tx, abrechnungId, eingabe);
  return plan.length !== vorhandene.length || plan.some((p, i) => p.id !== vorhandene[i].id || p.inhaltGeaendert);
}

/**
 * Gleicht die Posten per Id ab (Entwurf Abschnitt 5, wie Mieter): vorhandene aktualisieren, neue anlegen,
 * entfernte löschen. Die Herkunft (`dokumentId`) bleibt, wenn die Eingabe keine nennt; eine genannte Herkunft
 * muss ein Dokument dieser Abrechnung sein.
 */
export async function gleichePostenAb(tx: Tx, abrechnungId: string, eingabe: AbrechnungDaten["posten"]) {
  const { vorhandene, behalten, plan } = await planePosten(tx, abrechnungId, eingabe);
  const entfernt = vorhandene.filter((p) => !behalten.has(p.id)).map((p) => p.id);
  if (entfernt.length > 0) await tx.abrechnungsposten.deleteMany({ where: { id: { in: entfernt } } });
  for (const { id, daten, geaendert } of plan) {
    if (!id) {
      await tx.abrechnungsposten.create({ data: { ...daten, abrechnungId } });
      continue;
    }
    if (geaendert) await tx.abrechnungsposten.update({ where: { id }, data: { ...daten, version: { increment: 1 } } });
  }
  return { anzahl: plan.length, entfernt: entfernt.length };
}
