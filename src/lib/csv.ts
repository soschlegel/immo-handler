// CSV für deutsche Tabellenkalkulationen: UTF-8 mit BOM, Semikolon, Zeilenende CRLF. Reine Funktionen.

/** Byte Order Mark, damit Excel die Datei als UTF-8 liest. */
export const BOM = "﻿";

/** Eine Zelle: Text (wird entschärft) oder fertig formatierte Zahl aus eigener Rechnung (`{ zahl }`). */
export type CsvZelle = string | null | undefined | { zahl: string };

const GEFAEHRLICH = /^[=+\-@\t\r]/;

/**
 * Entschärft einen Text gegen CSV-Injection: Beginnt er mit `=`, `+`, `-`, `@`, Tab oder Wagenrücklauf, wird ein
 * Apostroph vorangestellt, damit die Tabellenkalkulation ihn nicht als Formel ausführt.
 */
export function entschaerfe(text: string): string {
  return GEFAEHRLICH.test(text) ? `'${text}` : text;
}

/** Setzt eine Zelle in Anführungszeichen, wenn sie Semikolon, Anführungszeichen oder Zeilenumbruch enthält. */
function maskiere(text: string): string {
  return /[;"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function zelle(z: CsvZelle): string {
  if (z === null || z === undefined) return "";
  if (typeof z === "object") return z.zahl;
  return maskiere(entschaerfe(z));
}

/** Zeilen → CSV-Text mit BOM. Leere Zeilen (`[]`) trennen Abschnitte. */
export function baueCsv(zeilen: CsvZelle[][]): string {
  return BOM + zeilen.map((z) => z.map(zelle).join(";")).join("\r\n") + "\r\n";
}

/** Cent → „1234,56“ bzw. „-1234,56“ (ohne Tausenderpunkt, ohne €), als Zahl-Zelle. */
export function centZelle(cent: number): { zahl: string } {
  const betrag = Math.abs(cent);
  const text = `${Math.floor(betrag / 100)},${String(betrag % 100).padStart(2, "0")}`;
  return { zahl: cent < 0 ? `-${text}` : text };
}
