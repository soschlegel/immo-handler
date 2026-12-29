// Steuer-Report je Jahr (Rechnung: src/lib/steuer-report.ts). Lesen ab VIEWER, aber nur über die Web-Sitzung:
// Report und CSV gibt es nicht über API-Keys (REST, MCP). Paket „steuer“: dazu Abschreibungsreihen, Hausgeld-
// Abrechnung und Wirtschaftsplan des Jahres (Rücklage), Instandhaltungen der vier Vorjahre (Verteilung, 15-Prozent-
// Grenze) und je Einheit Mietverhältnisse mit Mietstufen und Vergleichsmiete („Bitte prüfen“). Die Abfragen laufen
// außerhalb einer Transaktion (Promise.all ist hier erlaubt). Paket „auswertungen“: `ladeReportsFuerAuswertung` liefert dieselben
// Reports mehrerer Jahre für die Auswertungen, die daraus nur Summen zeigen (auch über REST und MCP, Entscheidung des Eigentümers).

import { berechneSteuerReport, type SteuerReport } from "@/lib/steuer-report";
import type { HausgeldAngabe } from "@/lib/steuer/ruecklage";
import { steuerReportFuerEigentuemer, type EigentuemerReport } from "@/lib/steuer-report-eigentum";
import { NichtGefundenFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import {
  anWohnungBedingung,
  eigentuemerBedingung,
  ladeSicht,
  objektEintraegeBedingung,
  objektOderWohnungBedingung,
  undBereich,
  wohnungBedingung,
  type Sicht,
} from "@/server/access/sicht";
import { BESTAND_AN_WOHNUNG, BESTAND_OBJEKT, BESTAND_OBJEKT_ODER_WOHNUNG, BESTAND_WOHNUNG } from "@/server/access/bestand";
import { db } from "@/server/db";
import { auswertungsAnteile } from "@/server/eigentum/wirksam";
import { hundertstelQm } from "@/lib/flaeche";
import { mietvergleichImJahr } from "@/lib/steuer/mietvergleich";
import { spanneAus } from "@/lib/mietrecht/vergleichsmiete";
import { jahrBereich } from "./buchung-filter";
import { ruecklageAusKontoauszug } from "@/server/kontoabgleich/ruecklage";

function verlangeWebLesen(akteur: Akteur) {
  verlangeLesen(akteur);
  if (akteur.art !== "sitzung") throw new VerbotenFehler("Der Steuer-Report ist nur über die Web-Oberfläche abrufbar.");
}

/**
 * Steuer-Report des Jahres; mit `eigentuemerId` (Paket „eigentuemer“) mit seinem Anteil gerechnet
 * (`src/lib/steuer-report-eigentum.ts`). Eine unbekannte Id → 404.
 */
export async function ladeSteuerReport(akteur: Akteur, jahr: number, eigentuemerId?: string): Promise<SteuerReport | EigentuemerReport> {
  verlangeWebLesen(akteur);
  return (await ladeReports(akteur, [jahr], eigentuemerId))[0];
}

/** Steuer-Reports mehrerer Jahre für „Steuer im Überblick“; der Aufrufer gibt daraus nur Summen aus, nie den Report selbst. */
export async function ladeReportsFuerAuswertung(akteur: Akteur, jahre: readonly number[], eigentuemerId?: string): Promise<(SteuerReport | EigentuemerReport)[]> {
  verlangeLesen(akteur);
  return ladeReports(akteur, jahre, eigentuemerId);
}

async function ladeReports(akteur: Akteur, jahre: readonly number[], eigentuemerId?: string): Promise<(SteuerReport | EigentuemerReport)[]> {
  const sicht = await ladeSicht(akteur);
  const e = eigentuemerId ? await db.eigentuemer.findFirst({ where: undBereich({ id: eigentuemerId }, eigentuemerBedingung(sicht)), select: { id: true, name: true } }) : null;
  if (eigentuemerId && !e) throw new NichtGefundenFehler("Diesen Eigentümer gibt es nicht.");
  const anteile = e ? await auswertungsAnteile(db) : null;
  const reports: (SteuerReport | EigentuemerReport)[] = [];
  // Jahr für Jahr: Ein Report stellt schon mehrere Abfragen gleichzeitig
  for (const jahr of jahre) {
    const gesamt = await ladeGesamtReport(jahr, sicht);
    reports.push(e && anteile ? steuerReportFuerEigentuemer(gesamt, e, anteile) : gesamt);
  }
  return reports;
}

/**
 * Eingeschränkte Sicht (Paket „zugang“): „gesamt“ ist der Bereich der Person; nichts Fremdes geht in die Rechnung ein.
 * Nur Bestand (Paket „kaufrechner“): Kaufkandidaten und verworfene Objekte zählen nicht.
 */
async function ladeGesamtReport(jahr: number, sicht: Sicht): Promise<SteuerReport> {
  const jahresende = new Date(Date.UTC(jahr, 11, 31));
  const vergleich = { vergleichsmieteVonCent: true, vergleichsmieteBisCent: true, vergleichsmieteMittelCent: true } as const;
  const [buchungen, grundsteuern, wohnungen, objekte, steuerPosten, abschreibungen, hausgeld, plaene, frueher] = await Promise.all([
    // Steuerrelevante Buchungen plus alle Grundsteuer-Buchungen (Regel „nie doppelt“ in berechneSteuerReport) und
    // alle nach § 35a gekennzeichneten (Regel 5, unabhängig von „steuerrelevant“).
    db.buchung.findMany({
      where: undBereich(
        {
          datum: jahrBereich(jahr),
          // Paket „steuer“: alle Instandhaltungen (15-Prozent-Grenze zählt auch nicht steuerrelevante)
          OR: [{ steuerrelevant: true }, { kategorie: "GRUNDSTEUER" as const }, { kategorie: "INSTANDHALTUNG" as const }, { steuerermaessigung: { not: null } }],
          AND: [BESTAND_OBJEKT_ODER_WOHNUNG],
        },
        objektOderWohnungBedingung(sicht),
      ),
      include: { dokument: { select: { id: true, titel: true } } },
    }),
    db.grundsteuer.findMany({ where: undBereich({ jahr, ...BESTAND_AN_WOHNUNG }, anWohnungBedingung(sicht)), select: { wohnungId: true, betragCent: true } }),
    db.wohnung.findMany({
      where: undBereich(BESTAND_WOHNUNG, wohnungBedingung(sicht)),
      select: {
        id: true,
        bezeichnung: true,
        wohnobjektId: true,
        wohnflaecheQm: true,
        // Paket „hinweise“
        ohneAbschreibung: true,
        version: true,
        ...vergleich,
        wohnobjekt: { select: { name: true, ...vergleich } },
        // Paket „steuer“: Mietverhältnisse, die das Jahr berühren, mit Mietstufen („Bitte prüfen“)
        mietverhaeltnisse: {
          where: { beginn: { lte: jahresende }, OR: [{ ende: null }, { ende: { gte: new Date(Date.UTC(jahr, 0, 1)) } }] },
          select: { beginn: true, ende: true, mietstufen: { select: { gueltigAb: true, kaltmieteCent: true, nebenkostenVorauszahlungCent: true } } },
        },
        // Selbstnutzungen, die das Jahr berühren (Regel 4)
        selbstnutzungen: {
          where: { beginn: { lte: new Date(Date.UTC(jahr, 11, 31)) }, OR: [{ ende: null }, { ende: { gte: new Date(Date.UTC(jahr, 0, 1)) } }] },
          select: { beginn: true, ende: true },
        },
      },
      orderBy: [{ wohnobjekt: { name: "asc" } }, { bezeichnung: "asc" }],
    }),
    db.wohnobjekt.findMany({ where: undBereich(BESTAND_OBJEKT, objektEintraegeBedingung(sicht)), select: { id: true, name: true }, orderBy: { name: "asc" } }),
    // Regel 5: nach § 35a gekennzeichnete Posten der Hausgeldabrechnungen des Jahres
    db.abrechnungsposten.findMany({
      where: { steuerermaessigung: { not: null }, abrechnung: undBereich({ art: "HAUSGELD" as const, jahr, ...BESTAND_AN_WOHNUNG }, anWohnungBedingung(sicht)) },
      select: {
        id: true,
        bezeichnung: true,
        betragCent: true,
        steuerermaessigung: true,
        lohnanteilCent: true,
        abrechnung: { select: { id: true, wohnungId: true } },
      },
      orderBy: [{ abrechnung: { wohnungId: "asc" } }, { reihenfolge: "asc" }],
    }),
    // Paket „steuer“: Abschreibungsreihen mit Beginn bis Jahresende
    db.abschreibung.findMany({
      where: undBereich({ beginn: { lte: jahresende }, AND: [BESTAND_OBJEKT_ODER_WOHNUNG] }, objektOderWohnungBedingung(sicht)),
      select: { id: true, bezeichnung: true, bemessungCent: true, satzBp: true, beginn: true, ende: true, art: true, nutzungsdauerJahre: true, dokument: { select: { id: true, titel: true } }, wohnungId: true, wohnobjektId: true },
      orderBy: [{ beginn: "asc" }, { id: "asc" }],
    }),
    db.abrechnung.findMany({
      where: undBereich({ art: "HAUSGELD" as const, jahr, ...BESTAND_AN_WOHNUNG }, anWohnungBedingung(sicht)),
      select: { id: true, wohnungId: true, ruecklageZufuehrungCent: true, ruecklageEntnahmeCent: true },
    }),
    db.ruecklagenplan.findMany({ where: undBereich({ jahr, ...BESTAND_AN_WOHNUNG }, anWohnungBedingung(sicht)), select: { id: true, wohnungId: true, zufuehrungCent: true, version: true } }),
    db.buchung.findMany({
      where: undBereich(
        {
          datum: { gte: new Date(Date.UTC(jahr - 4, 0, 1)), lt: new Date(Date.UTC(jahr, 0, 1)) },
          art: "AUSGABE" as const,
          kategorie: "INSTANDHALTUNG" as const,
          AND: [BESTAND_OBJEKT_ODER_WOHNUNG],
        },
        objektOderWohnungBedingung(sicht),
      ),
      include: { dokument: { select: { id: true, titel: true } } },
    }),
  ]);
  const angaben = new Map<string, HausgeldAngabe>();
  const angabe = (wohnungId: string) =>
    angaben.get(wohnungId) ??
    angaben.set(wohnungId, { wohnungId, abrechnungId: null, zufuehrungCent: null, entnahmeCent: null, planId: null, planCent: null }).get(wohnungId)!;
  for (const a of hausgeld) Object.assign(angabe(a.wohnungId), { abrechnungId: a.id, zufuehrungCent: a.ruecklageZufuehrungCent, entnahmeCent: a.ruecklageEntnahmeCent });
  for (const p of plaene) Object.assign(angabe(p.wohnungId), { planId: p.id, planCent: p.zufuehrungCent, planVersion: p.version });
  // Paket „konto“: Rücklagenanteile aus den Hausgeld-Zahlungen laut Kontoauszug (vorläufig, nach dem Wirtschaftsplan)
  for (const [wohnungId, k] of await ruecklageAusKontoauszug(wohnungen.map((w) => w.id), jahr)) Object.assign(angabe(wohnungId), { kontoauszugCent: k.cent, kontoauszugZahlungen: k.zahlungen });
  return berechneSteuerReport({
    jahr,
    buchungen: buchungen.map(({ dokument, ...b }) => ({ ...b, beleg: dokument })),
    grundsteuern,
    wohnungen: wohnungen.map((w) => ({
      id: w.id,
      bezeichnung: w.bezeichnung,
      wohnobjektName: w.wohnobjekt.name,
      wohnobjektId: w.wohnobjektId,
      selbstnutzungen: w.selbstnutzungen,
      vermietetImJahr: w.mietverhaeltnisse.length > 0,
      ohneAbschreibung: w.ohneAbschreibung,
      version: w.version,
      mietvergleich: mietvergleichImJahr(
        jahr,
        w.mietverhaeltnisse.map((m) => ({ beginn: m.beginn, ende: m.ende, stufen: m.mietstufen })),
        { einheit: spanneAus(w), objekt: spanneAus(w.wohnobjekt) },
        hundertstelQm(w.wohnflaecheQm),
      ),
    })),
    abschreibungen: abschreibungen.map(({ dokument, ...r }) => ({ ...r, beleg: dokument })),
    hausgeld: [...angaben.values()],
    fruehereInstandhaltung: frueher.map(({ dokument, ...b }) => ({ ...b, beleg: dokument })),
    objekte,
    steuerPosten: steuerPosten.map((p) => ({
      id: p.id,
      wohnungId: p.abrechnung.wohnungId,
      abrechnungId: p.abrechnung.id,
      bezeichnung: p.bezeichnung,
      betragCent: p.betragCent,
      steuerermaessigung: p.steuerermaessigung as NonNullable<typeof p.steuerermaessigung>,
      lohnanteilCent: p.lohnanteilCent,
    })),
  });
}

/** Jahre mit Buchungen oder Grundsteuer, dazu das laufende und das Vorjahr; neueste zuerst. */
export async function finanzJahre(akteur: Akteur, heute: Date): Promise<number[]> {
  verlangeLesen(akteur);
  const sicht = await ladeSicht(akteur);
  const [b, g] = await Promise.all([
    db.buchung.aggregate({ where: undBereich(BESTAND_OBJEKT_ODER_WOHNUNG, objektOderWohnungBedingung(sicht)), _min: { datum: true }, _max: { datum: true } }),
    db.grundsteuer.aggregate({ where: undBereich(BESTAND_AN_WOHNUNG, anWohnungBedingung(sicht)), _min: { jahr: true }, _max: { jahr: true } }),
  ]);
  const aktuell = heute.getUTCFullYear();
  const kandidaten = [aktuell, aktuell - 1, b._min.datum?.getUTCFullYear(), b._max.datum?.getUTCFullYear(), g._min.jahr, g._max.jahr].filter(
    (j): j is number => typeof j === "number",
  );
  const von = Math.max(Math.min(...kandidaten), aktuell - 50);
  const bis = Math.min(Math.max(...kandidaten), aktuell + 5);
  const jahre: number[] = [];
  for (let j = bis; j >= von; j--) jahre.push(j);
  return jahre;
}
