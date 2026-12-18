// Steuer-Report je Jahr (Rechnung: src/lib/steuer-report.ts). Lesen ab VIEWER, aber nur über die Web-Sitzung:
// Report und CSV gibt es nicht über API-Keys (REST, MCP).

import { berechneSteuerReport, type SteuerReport } from "@/lib/steuer-report";
import { VerbotenFehler } from "@/server/access/fehler";
import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { jahrBereich } from "./buchung-filter";

function verlangeWebLesen(akteur: Akteur) {
  verlangeLesen(akteur);
  if (akteur.art !== "sitzung") throw new VerbotenFehler("Der Steuer-Report ist nur über die Web-Oberfläche abrufbar.");
}

export async function ladeSteuerReport(akteur: Akteur, jahr: number): Promise<SteuerReport> {
  verlangeWebLesen(akteur);
  const [buchungen, grundsteuern, wohnungen, objekte] = await Promise.all([
    // Steuerrelevante Buchungen plus alle Grundsteuer-Buchungen (Regel „nie doppelt“ in berechneSteuerReport).
    db.buchung.findMany({
      where: { datum: jahrBereich(jahr), OR: [{ steuerrelevant: true }, { kategorie: "GRUNDSTEUER" }] },
      include: { dokument: { select: { id: true, titel: true } } },
    }),
    db.grundsteuer.findMany({ where: { jahr }, select: { wohnungId: true, betragCent: true } }),
    db.wohnung.findMany({
      select: { id: true, bezeichnung: true, wohnobjekt: { select: { name: true } } },
      orderBy: [{ wohnobjekt: { name: "asc" } }, { bezeichnung: "asc" }],
    }),
    db.wohnobjekt.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  return berechneSteuerReport({
    jahr,
    buchungen: buchungen.map(({ dokument, ...b }) => ({ ...b, beleg: dokument })),
    grundsteuern,
    wohnungen: wohnungen.map((w) => ({ id: w.id, bezeichnung: w.bezeichnung, wohnobjektName: w.wohnobjekt.name })),
    objekte,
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
