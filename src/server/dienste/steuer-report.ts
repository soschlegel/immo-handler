// Steuer-Report je Jahr (Rechnung: src/lib/steuer-report.ts). Lesen ab VIEWER, aber nur über die Web-Sitzung:
// Report und CSV gibt es nicht über API-Keys (REST, MCP).

import type { Prisma } from "@/generated/prisma/client";
import { berechneSteuerReport, type SteuerReport } from "@/lib/steuer-report";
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
import { db } from "@/server/db";
import { auswertungsAnteile } from "@/server/eigentum/wirksam";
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
  const sicht = await ladeSicht(akteur);
  const gesamt = await ladeGesamtReport(jahr, sicht);
  if (!eigentuemerId) return gesamt;
  const e = await db.eigentuemer.findFirst({ where: undBereich({ id: eigentuemerId }, eigentuemerBedingung(sicht)), select: { id: true, name: true } });
  if (!e) throw new NichtGefundenFehler("Diesen Eigentümer gibt es nicht.");
  return steuerReportFuerEigentuemer(gesamt, e, await auswertungsAnteile(db));
}

/** Eingeschränkte Sicht (Paket „zugang“): „gesamt“ ist der Bereich der Person; nichts Fremdes geht in die Rechnung ein. */
async function ladeGesamtReport(jahr: number, sicht: Sicht): Promise<SteuerReport> {
  const [buchungen, grundsteuern, wohnungen, objekte, steuerPosten] = await Promise.all([
    // Steuerrelevante Buchungen plus alle Grundsteuer-Buchungen (Regel „nie doppelt“ in berechneSteuerReport) und
    // alle nach § 35a gekennzeichneten (Regel 5, unabhängig von „steuerrelevant“).
    db.buchung.findMany({
      where: undBereich(
        {
          datum: jahrBereich(jahr),
          OR: [{ steuerrelevant: true }, { kategorie: "GRUNDSTEUER" as const }, { steuerermaessigung: { not: null } }],
        },
        objektOderWohnungBedingung(sicht),
      ),
      include: { dokument: { select: { id: true, titel: true } } },
    }),
    db.grundsteuer.findMany({ where: undBereich({ jahr }, anWohnungBedingung(sicht)), select: { wohnungId: true, betragCent: true } }),
    db.wohnung.findMany({
      where: wohnungBedingung(sicht),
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
    db.wohnobjekt.findMany({ where: objektEintraegeBedingung(sicht), select: { id: true, name: true }, orderBy: { name: "asc" } }),
    // Regel 5: nach § 35a gekennzeichnete Posten der Hausgeldabrechnungen des Jahres
    db.abrechnungsposten.findMany({
      where: { steuerermaessigung: { not: null }, abrechnung: undBereich({ art: "HAUSGELD" as const, jahr }, anWohnungBedingung(sicht)) },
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
  const sicht = await ladeSicht(akteur);
  const [b, g] = await Promise.all([
    db.buchung.aggregate({ where: objektOderWohnungBedingung(sicht), _min: { datum: true }, _max: { datum: true } }),
    db.grundsteuer.aggregate({ where: anWohnungBedingung(sicht), _min: { jahr: true }, _max: { jahr: true } }),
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
