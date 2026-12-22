// Uebersicht.csv der Jahresmappe: Semikolon, UTF-8 mit BOM, deutsche Zahlen, Texte gegen Formel-Injektion
// entschärft – derselbe Weg wie beim Steuer-Report (src/lib/csv.ts). Reine Funktion.

import { baueCsv, centZelle, type CsvZelle } from "@/lib/csv";
import type { Jahresmappe } from "./typen";
import { uebersichtKopf, uebersichtSummen, uebersichtZeilen } from "./uebersicht";

export const CSV_SPALTEN = [
  "Gruppe",
  "Datum",
  "Art",
  "Titel/Beschreibung",
  "Ort",
  "Einnahme",
  "Ausgabe",
  "steuerrelevant",
  "§ 35a",
  "Lohnanteil",
  "Datei",
  "Hinweis",
];

const cent = (c: number | null): CsvZelle => (c === null ? null : centZelle(c));

export function mappenCsv(m: Jahresmappe, datei: (dokumentId: string) => string): string {
  const kopf = uebersichtKopf(m);
  const zeilen: CsvZelle[][] = [
    [kopf.titel],
    [`Filter: ${kopf.filter}`],
    ...kopf.hinweise.map((h) => [h]),
    [],
    ["Summen"],
    ...uebersichtSummen(m).map(([titel, c]) => [titel, centZelle(c)]),
    [],
    CSV_SPALTEN,
    ...uebersichtZeilen(m, datei).map((z) => [
      z.gruppe,
      z.datum,
      z.art,
      z.titel,
      z.ort,
      cent(z.einnahmeCent),
      cent(z.ausgabeCent),
      z.steuerrelevant === null ? null : z.steuerrelevant ? "ja" : "nein",
      z.p35a,
      cent(z.lohnanteilCent),
      z.datei,
      // CSV bleibt wie bisher: Beträge und Anteile im Hinweis mit normalem Leerzeichen (Anzeige: geschützt).
      z.hinweis.replace(/\u00a0/g, " "),
    ]),
  ];
  return baueCsv(zeilen);
}
