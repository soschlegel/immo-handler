// Wächter (Paket „luecken3“): Wer den Status einer Aufgabe schreibt, führt in derselben Datei den Hinweis nach (AGENTS.md „Hinweise folgen dem
// Stand“). Gelesen wird der Quelltext: je Schreibbefehl an `aufgabe`, dessen `data` den Status nennt, ein Aufruf von `fuehreAufgabenHinweisNachInTx`.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const dateien = (ordner: string): string[] =>
  readdirSync(ordner, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? dateien(join(ordner, e.name)) : /(?<!\.test|test-hilfe)\.ts$/.test(e.name) ? [join(ordner, e.name)] : []));

/** Argumente eines Aufrufs ab der öffnenden Klammer. */
function argumente(text: string, auf: number): string {
  let tiefe = 0;
  for (let i = auf; i < text.length; i++) {
    if (text[i] === "(") tiefe++;
    else if (text[i] === ")" && --tiefe === 0) return text.slice(auf, i);
  }
  return text.slice(auf);
}

function statusWechsel(text: string): number {
  return [...text.matchAll(/\baufgabe\.(?:update|updateMany|updateManyAndReturn|upsert)\(/g)].filter((m) => {
    const arg = argumente(text, m.index + m[0].length - 1);
    return /\bstatus\b/.test(arg.slice(Math.max(0, arg.search(/\b(?:data|update):/))));
  }).length;
}

describe("Status einer Aufgabe und ihr Hinweis", () => {
  it("erkennt Statuswechsel, nicht aber Filter auf den Status", () => {
    expect(statusWechsel('await tx.aufgabe.updateMany({ where: { id }, data: { status: "ERLEDIGT" } })')).toBe(1);
    expect(statusWechsel('await tx.aufgabe.updateMany({ where: { status: "OFFEN" }, data: { schadenId } })')).toBe(0);
  });

  it("jeder Statuswechsel führt den Hinweis nach", () => {
    const stellen = dateien(join("src", "server")).map((pfad) => {
      const text = readFileSync(pfad, "utf8");
      return { pfad, wechsel: statusWechsel(text), nachgefuehrt: text.split("await fuehreAufgabenHinweisNachInTx(").length - 1 };
    });
    expect(stellen.reduce((n, s) => n + s.wechsel, 0)).toBeGreaterThanOrEqual(4);
    expect(stellen.filter((s) => s.nachgefuehrt < s.wechsel)).toEqual([]);
  });
});
