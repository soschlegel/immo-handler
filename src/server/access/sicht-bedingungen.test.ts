// Wächter: Die Bausteine der Sicht kommen nur über sicht.ts (AGENTS.md: „Wer was sieht, bestimmt nur sicht.ts“).
// sicht-bedingungen.ts ist ein Teil davon und wird außer von sicht.ts nirgends importiert.

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function dateien(ordner: string): string[] {
  return readdirSync(ordner).flatMap((n) => {
    const pfad = join(ordner, n);
    if (statSync(pfad).isDirectory()) return n === "generated" ? [] : dateien(pfad);
    return /\.(ts|tsx)$/.test(n) ? [pfad] : [];
  });
}

describe("Sicht nur über sicht.ts", () => {
  it("sicht-bedingungen.ts wird nur von sicht.ts importiert", () => {
    const fremd = dateien("src")
      .filter((p) => !p.replace(/\\/g, "/").endsWith("access/sicht.ts") && !p.endsWith("sicht-bedingungen.test.ts"))
      .filter((p) => /from\s+["'][^"']*sicht-bedingungen["']/.test(readFileSync(p, "utf8")));
    expect(fremd).toEqual([]);
  });
});
