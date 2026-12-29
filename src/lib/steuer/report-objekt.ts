// Steuer-Report eines einzelnen Wohnobjekts (Paket „steuer2“, PDF für den Steuerberater). Reine Funktion über dem fertigen
// Report (gesamt oder eines Eigentümers): Es wird nichts neu gerechnet, nur ausgewählt und summiert.
//
// Paket „auswertungen“: dieselbe Auswahl auch für eine einzelne Einheit (`steuerReportFuerOrte`).
//
// Regeln:
// 1. Es bleiben die Einheiten des Objekts und der Bereich „am Objekt“ mit ihren Buchungen, Hinweisen und Schritten.
// 2. Die Gesamtsumme ist die Summe dieser Bereiche; die Reports aller Objekte ergeben zusammen den Report für alles.

import { summen, type SteuerReport } from "@/lib/steuer-report";

export function steuerReportFuerObjekt<R extends SteuerReport>(report: R, wohnobjektId: string, wohnungIds: ReadonlySet<string>): R {
  return steuerReportFuerOrte(report, wohnungIds, new Set([wohnobjektId]));
}

/** Nur die genannten Einheiten und Bereiche „am Objekt“. */
export function steuerReportFuerOrte<R extends SteuerReport>(report: R, wohnungIds: ReadonlySet<string>, objektIds: ReadonlySet<string>): R {
  const drin = (x: { wohnungId: string | null; wohnobjektId: string | null }) => (x.wohnungId ? wohnungIds.has(x.wohnungId) : x.wohnobjektId !== null && objektIds.has(x.wohnobjektId));
  const wohnungen = report.wohnungen.filter((w) => wohnungIds.has(w.id));
  const objekte = report.objekte.filter((o) => objektIds.has(o.id));
  const buchungen = report.buchungen.filter(drin);
  const grundsteuer = wohnungen.reduce((s, w) => s + (w.grundsteuer?.gezaehlt ? w.grundsteuer.anteiligCent : 0), 0);
  return {
    ...report,
    wohnungen,
    objekte,
    buchungen,
    gesamt: summen(buchungen, grundsteuer, [...wohnungen, ...objekte].flatMap((b) => b.zusatz)),
    selbstgenutzt: report.selbstgenutzt.filter((x) => wohnungIds.has(x.id)),
    pruefen: report.pruefen.filter(drin),
    ansatz: report.ansatz.filter(drin),
  };
}
