// Wächter: Alle Spalten mit Datei-Hash im Prisma-Schema stehen in DATEI_SPALTEN (sonst zählte der Abgleich
// Dateien neuer Tabellen als „ohne Verweis“).

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DATEI_SPALTEN } from "./ablage";

describe("Abgleich der Ablage", () => {
  it("kennt alle Spalten mit Datei-Hash aus dem Schema", () => {
    const schema = readFileSync("prisma/schema.prisma", "utf8");
    const gefunden: string[] = [];
    let modell = "";
    for (const zeile of schema.split(/\r?\n/)) {
      const m = /^model (\w+) \{/.exec(zeile);
      if (m) modell = m[1];
      const feld = /^\s+(\w+)\s+String\??(?:\s|$)/.exec(zeile);
      if (modell && feld && /^(sha256|\w+Sha)$/.test(feld[1])) gefunden.push(`${modell}.${feld[1]}`);
    }
    expect(gefunden.sort()).toEqual([...DATEI_SPALTEN].sort());
  });
});
