// Steuer-Report je Jahr (Rechnung: src/lib/steuer-report.ts). Lesen ab VIEWER, aber nur über die Web-Sitzung:
// Report und CSV gibt es nicht über API-Keys (REST, MCP).

import { berechneSteuerReport, type SteuerReport } from "@/lib/steuer-report";
import { steuerReportFuerEigentuemer, type EigentuemerReport, type ReportAnteile } from "@/lib/steuer-report-eigentum";
import { NichtGefundenFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { anteileDerObjekte, eigentumDerEinheiten } from "@/server/eigentum/wirksam";
import { jahrBereich } from "./buchung-filter";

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
  const gesamt = await ladeGesamtReport(jahr);
  if (!eigentuemerId) return gesamt;
  const e = await db.eigentuemer.findUnique({ where: { id: eigentuemerId }, select: { id: true, name: true } });
  if (!e) throw new NichtGefundenFehler("Diesen Eigentümer gibt es nicht.");
  return steuerReportFuerEigentuemer(gesamt, e, await reportAnteile());
}

/** Anteile für den Report je Eigentümer: wirksame je Einheit; am Objekt mit genau einer Einheit deren Anteile. */
async function reportAnteile(): Promise<ReportAnteile> {
  const einheiten = await db.wohnung.findMany({ select: { id: true, wohnobjektId: true } });
  const wirksam = await eigentumDerEinheiten(db, einheiten.map((w) => w.id));
  const objektIds = [...new Set(einheiten.map((w) => w.wohnobjektId))];
  const alleObjekte = await db.wohnobjekt.findMany({ select: { id: true } });
  const eigene = await anteileDerObjekte(db, alleObjekte.map((o) => o.id));
  const einheit = new Map([...wirksam].map(([id, w]) => [id, w.anteile]));
  const objekt = new Map(
    alleObjekte.map((o) => {
      const seine = einheiten.filter((w) => w.wohnobjektId === o.id);
      return [o.id, seine.length === 1 && objektIds.includes(o.id) ? (einheit.get(seine[0].id) ?? []) : (eigene.get(o.id) ?? [])];
    }),
  );
  return { einheit, objekt };
}

async function ladeGesamtReport(jahr: number): Promise<SteuerReport> {
  const [buchungen, grundsteuern, wohnungen, objekte, steuerPosten] = await Promise.all([
    // Steuerrelevante Buchungen plus alle Grundsteuer-Buchungen (Regel „nie doppelt“ in berechneSteuerReport) und
    // alle nach § 35a gekennzeichneten (Regel 5, unabhängig von „steuerrelevant“).
    db.buchung.findMany({
      where: {
        datum: jahrBereich(jahr),
        OR: [{ steuerrelevant: true }, { kategorie: "GRUNDSTEUER" }, { steuerermaessigung: { not: null } }],
      },
      include: { dokument: { select: { id: true, titel: true } } },
    }),
    db.grundsteuer.findMany({ where: { jahr }, select: { wohnungId: true, betragCent: true } }),
    db.wohnung.findMany({
      select: {
        id: true,
        bezeichnung: true,
        wohnobjektId: true,
        wohnobjekt: { select: { name: true } },
        // Selbstnutzungen, die das Jahr berühren (Regel 4)
        selbstnutzungen: {
          where: { beginn: { lte: new Date(Date.UTC(jahr, 11, 31)) }, OR: [{ ende: null }, { ende: { gte: new Date(Date.UTC(jahr, 0, 1)) } }] },
          select: { beginn: true, ende: true },
        },
      },
      orderBy: [{ wohnobjekt: { name: "asc" } }, { bezeichnung: "asc" }],
    }),
    db.wohnobjekt.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
    // Regel 5: nach § 35a gekennzeichnete Posten der Hausgeldabrechnungen des Jahres
    db.abrechnungsposten.findMany({
      where: { steuerermaessigung: { not: null }, abrechnung: { art: "HAUSGELD", jahr } },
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
  ]);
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
    })),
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
  const [b, g] = await Promise.all([
    db.buchung.aggregate({ _min: { datum: true }, _max: { datum: true } }),
    db.grundsteuer.aggregate({ _min: { jahr: true }, _max: { jahr: true } }),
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
