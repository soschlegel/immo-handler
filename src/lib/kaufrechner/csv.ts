// Tilgungsplan als CSV (Semikolon, UTF-8 mit BOM, CRLF) über den gemeinsamen Baustein `@/lib/csv`.
//
// Regeln:
// - Abschnitt „Summe aller Darlehen“, danach je Darlehen ein Abschnitt; Abschnitte durch eine Leerzeile getrennt.
// - Spalten: Jahr; Kalenderjahr; Zinsen; Tilgung; Sondertilgung; Rate; Restschuld. Beträge als „1234,56“.
// - Namen der Darlehen sind Texte und werden von `baueCsv` gegen Formel-Injektion entschärft.

import { baueCsv, centZelle, type CsvZelle } from "@/lib/csv";
import type { Ergebnis, PlanJahr } from "./typen";

const KOPF: CsvZelle[] = ["Jahr", "Kalenderjahr", "Zinsen", "Tilgung", "Sondertilgung", "Rate", "Restschuld"];

function zeilen(jahre: PlanJahr[]): CsvZelle[][] {
  return jahre.map((j) => [
    { zahl: String(j.jahr) },
    { zahl: String(j.kalenderjahr) },
    centZelle(j.zinsenCent),
    centZelle(j.tilgungCent),
    centZelle(j.sondertilgungCent),
    centZelle(j.rateCent),
    centZelle(j.restschuldCent),
  ]);
}

export function tilgungsplanCsv(ergebnis: Ergebnis): string {
  const f = ergebnis.finanzierung;
  const alle: CsvZelle[][] = [["Tilgungsplan ab", f.beginn], [], ["Summe aller Darlehen"], KOPF, ...zeilen(f.jahre)];
  for (const d of f.darlehen) {
    alle.push([], [`Darlehen ${d.index + 1}`, d.name], KOPF, ...zeilen(d.jahre));
  }
  return baueCsv(alle);
}
