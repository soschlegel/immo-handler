import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { aufgabeHref } from "./aufgabe-adresse";
import { vorgangHref } from "./vorgang/vorgang";

const dateien = (ordner: string): string[] =>
  readdirSync(ordner, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === "generated" ? [] : dateien(join(ordner, e.name))) : /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [join(ordner, e.name)] : []));

describe("Adresse einer Aufgabe", () => {
  it("führt auf ihre Seite, auf Wunsch mit offenem Formular", () => {
    expect(aufgabeHref("a1")).toBe("/aufgaben/a1");
    expect(aufgabeHref("a1", { bearbeiten: true })).toBe("/aufgaben/a1?formular=aufgabe:a1");
    expect(vorgangHref({ art: "aufgabe", id: "a1" })).toBe(aufgabeHref("a1"));
  });

  it("entsteht nur hier: keine selbst gebaute Adresse und kein Verweis auf die Zeile einer Liste", () => {
    const selbst = dateien("src")
      .filter((d) => !d.endsWith("aufgabe-adresse.ts"))
      .filter((d) => /\/aufgaben\/\$\{|#aufgabe-\$\{|\/aufgaben\?[^`"']*formular=aufgabe:\$\{/.test(readFileSync(d, "utf8")));
    expect(selbst).toEqual([]);
  });
});
