// Wächter gegen Fehlalarme der Geheimnis-Suche von GitHub (Secret Scanning): Ein Ausdruck wie
// eine Variable `s` mit langem Feldnamen dahinter (so geschehen mit dem Feld p35aAbrechnungLohnanteilCent der
// Summen der Jahresmappe) passt auf das Muster eines
// „HashiCorp Vault Service Token“ (`s.` und mindestens 24 Buchstaben/Ziffern) und wurde als Geheimnis gemeldet.
// Deshalb heißen solche Variablen sprechend (z. B. `summen`, `sitzung` statt `s`). Der Test liest alle Quelltexte
// unter src/ (ohne generierte Dateien) und schlägt fehl, sobald das Muster wieder vorkommt.

import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const WURZEL = join(__dirname, "..");
const MUSTER = /\bs\.[A-Za-z0-9]{24,}/g;
const AUSGENOMMEN = new Set(["generated"]);

function dateien(ordner: string): string[] {
  return readdirSync(ordner, { withFileTypes: true }).flatMap((e) => {
    const pfad = join(ordner, e.name);
    if (e.isDirectory()) return AUSGENOMMEN.has(e.name) ? [] : dateien(pfad);
    return /\.(ts|tsx|mjs|js)$/.test(e.name) ? [pfad] : [];
  });
}

describe("Quelltext ohne Fehlalarm der Geheimnis-Suche", () => {
  it("kein Ausdruck der Form s.<24+ Buchstaben/Ziffern> unter src/", () => {
    const treffer: string[] = [];
    const liste = dateien(WURZEL);
    expect(liste.length).toBeGreaterThan(0);
    for (const pfad of liste) {
      const zeilen = readFileSync(pfad, "utf8").split(/\r?\n/);
      zeilen.forEach((zeile, i) => {
        for (const m of zeile.matchAll(MUSTER)) treffer.push(`${relative(WURZEL, pfad).replace(/\\/g, "/")}:${i + 1}: ${m[0]}`);
      });
    }
    expect(treffer).toEqual([]);
  });
});
