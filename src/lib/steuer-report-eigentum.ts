// Steuer-Report je Eigentümer (Paket „eigentuemer“). Reine Funktion über dem fertigen Gesamtreport
// (`berechneSteuerReport`), damit alle Regeln dort (Selbstnutzung, Grundsteuer nie doppelt, Buchungen am Objekt)
// unverändert gelten.
//
// Regeln:
// 1. Jede gezählte Buchung wird nach den Anteilen ihres Ortes geteilt (`teileCent`: ganze Cent, Restcent nach
//    festem Verfahren): an einer Einheit deren wirksame Anteile; am Wohnobjekt mit genau einer Einheit (Regel 6 des
//    Reports) die Anteile dieser Einheit, sonst die Anteile des Wohnobjekts selbst. Die gezählte Grundsteuer einer
//    Einheit ebenso. Damit ist die Summe der Reports aller Eigentümer eines Ortes centgenau der Gesamtreport.
// 2. Der Eigentümer sieht nur Bereiche und Buchungen, an deren Ort er einen Anteil > 0 hat; Anteil je Zeile.
// 3. Orte ohne Eigentümer gehören niemandem: Sie stehen nur im Gesamtreport (Hinweis `ohneEigentuemer`).
// 4. Der § 35a-Teil (selbst genutzte Einheiten) bleibt mit vollen Beträgen, nur für Einheiten mit seinem Anteil –
//    wie im Gesamtreport bleibt die Aufteilung der Steuererklärung überlassen.
// 5. Paket „steuer“: Zusätzliche Zeilen (AfA, Rücklage, verteilte Teile) werden wie Buchungen nach den Anteilen ihres
//    Ortes geteilt; die Gliederung entsteht aus den geteilten Beträgen neu. „Bitte prüfen“ zeigt nur Punkte an Orten
//    mit seinem Anteil. Auch hier ist die Summe der Teile aller Eigentümer centgenau das Ganze.
// 6. Paket „steuer2“: Die Schritte je Buchung (`ansatz`) werden jeder für sich geteilt; so geht die Überleitung zu seiner
//    Jahresmappe (Summen ebenfalls mit `centFuer` je Buchung) centgenau auf.

import { anteilVon, centFuer, type Anteil } from "./eigentum";
import { summen, type Bereich, type ReportZeile, type SteuerReport } from "./steuer-report";
import type { ZusatzZeile } from "./steuer/zusatz";

export interface ReportAnteile {
  /** wirksame Anteile je Einheit */
  einheit: Map<string, Anteil[]>;
  /** Anteile für Buchungen am Wohnobjekt (Regel 1: bei genau einer Einheit deren Anteile) */
  objekt: Map<string, Anteil[]>;
}

export interface EigentuemerReport extends SteuerReport {
  eigentuemer: { id: string; name: string };
  /** Bereiche des Gesamtreports ohne zugeordnete Eigentümer (zählen bei niemandem) */
  ohneEigentuemer: string[];
}

export function steuerReportFuerEigentuemer(
  gesamt: SteuerReport,
  eigentuemer: { id: string; name: string },
  anteile: ReportAnteile,
): EigentuemerReport {
  const anteileVon = (b: { wohnungId: string | null; wohnobjektId: string | null }): Anteil[] =>
    (b.wohnungId ? anteile.einheit.get(b.wohnungId) : b.wohnobjektId ? anteile.objekt.get(b.wohnobjektId) : undefined) ?? [];

  const buchungen: ReportZeile[] = [];
  for (const b of gesamt.buchungen) {
    const liste = anteileVon(b);
    const bp = anteilVon(liste, eigentuemer.id);
    if (bp === 0) continue;
    buchungen.push({ ...b, betragCent: centFuer(b.betragCent, liste, eigentuemer.id), anteilBasispunkte: bp });
  }

  const teileZusatz = (liste: ZusatzZeile[]): ZusatzZeile[] =>
    liste.flatMap((z) => {
      const a = anteileVon(z);
      const bp = anteilVon(a, eigentuemer.id);
      return bp === 0 ? [] : [{ ...z, cent: centFuer(z.cent, a, eigentuemer.id), anteilBasispunkte: bp }];
    });

  const bereichAnteil = (bereich: Bereich) =>
    bereich.art === "wohnung" ? (anteile.einheit.get(bereich.id) ?? []) : (anteile.objekt.get(bereich.id) ?? []);
  const umrechnen = (bereich: Bereich): Bereich | null => {
    const liste = bereichAnteil(bereich);
    const bp = anteilVon(liste, eigentuemer.id);
    if (bp === 0) return null;
    const eigene = buchungen.filter((b) => (bereich.art === "wohnung" ? b.wohnungId === bereich.id : !b.wohnungId && b.wohnobjektId === bereich.id));
    const gs = bereich.grundsteuer && { ...bereich.grundsteuer, anteiligCent: centFuer(bereich.grundsteuer.anteiligCent, liste, eigentuemer.id) };
    return { ...bereich, ...summen(eigene, gs?.gezaehlt ? gs.anteiligCent : 0, teileZusatz(bereich.zusatz)), grundsteuer: gs, anteilBasispunkte: bp };
  };
  const wohnungen = gesamt.wohnungen.map(umrechnen).filter((b): b is Bereich => b !== null);
  const objekte = gesamt.objekte.map(umrechnen).filter((b): b is Bereich => b !== null);
  const grundsteuer = wohnungen.reduce((s, w) => s + (w.grundsteuer?.gezaehlt ? w.grundsteuer.anteiligCent : 0), 0);

  return {
    ...gesamt,
    wohnungen,
    objekte,
    buchungen,
    gesamt: summen(buchungen, grundsteuer, [...wohnungen, ...objekte].flatMap((b) => b.zusatz)),
    ansatz: gesamt.ansatz.flatMap((z) => {
      const a = anteileVon(z);
      if (anteilVon(a, eigentuemer.id) === 0) return [];
      const teil = (cent: number) => centFuer(cent, a, eigentuemer.id);
      return [{ ...z, vollCent: teil(z.vollCent), teilCent: teil(z.teilCent), gezaehltCent: teil(z.gezaehltCent) }];
    }),
    pruefen: gesamt.pruefen.filter((p) => anteilVon(anteileVon(p), eigentuemer.id) > 0),
    selbstgenutzt: gesamt.selbstgenutzt.filter((s) => anteilVon(anteile.einheit.get(s.id) ?? [], eigentuemer.id) > 0),
    eigentuemer,
    ohneEigentuemer: [...gesamt.wohnungen, ...gesamt.objekte].filter((b) => bereichAnteil(b).length === 0).map((b) => b.titel),
  };
}
