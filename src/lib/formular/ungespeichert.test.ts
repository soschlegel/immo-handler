import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { schonGetippt, verlaesst } from "./ungespeichert";

describe("Wann ein Formular verlassen wird", () => {
  const seite = "http://x/mietvertraege/1?a=1";
  it("Seite: jede andere Adresse; nicht das Öffnen, Wechseln und Schließen des Detailfelds und kein Anker", () => {
    expect(verlaesst("seite", seite, "http://x/kontakte")).toBe(true);
    expect(verlaesst("seite", seite, "http://x/mietvertraege/1?a=2")).toBe(true);
    for (const z of [`${seite}&formular=vorschau`, `${seite}#feld`]) expect(verlaesst("seite", seite, z)).toBe(false);
    expect(verlaesst("seite", `${seite}&formular=vorschau`, seite)).toBe(false);
    expect(verlaesst("seite", `${seite}&formular=vorschau`, "http://x/kontakte")).toBe(true);
  });
  it("Detailfeld: auch sein Schließen und der Wechsel auf einen anderen Eintrag", () => {
    expect(verlaesst("detailfeld", `${seite}&formular=b:1`, seite)).toBe(true);
    expect(verlaesst("detailfeld", `${seite}&formular=b:1`, `${seite}&formular=b:2`)).toBe(true);
    expect(verlaesst("detailfeld", `${seite}&formular=b:1`, `${seite}&formular=b:1#x`)).toBe(false);
  });
});

describe("Schon vor der Hydrierung getippt", () => {
  const f = (type: string, value: string, defaultValue: string) => ({ type, value, defaultValue });
  it("nur Textfelder mit anderem Inhalt; Zeilenenden und Ränder zählen nicht", () => {
    expect(schonGetippt([f("text", "neu", "alt")])).toBe(true);
    expect(schonGetippt([f("text", "a", "a"), f("textarea", "neu", "")])).toBe(true);
    expect(schonGetippt([f("textarea", "a\nb", "a\r\nb"), f("text", "a", " a"), f("hidden", "1", ""), f("checkbox", "on", ""), f("file", "x", "")])).toBe(false);
  });
});

describe("Wächter: Formulare melden nur über den gemeinsamen Hook", () => {
  const dateien = (o: string): string[] => readdirSync(o, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? dateien(join(o, e.name)) : e.name.endsWith(".tsx") ? [join(o, e.name)] : []));
  it("kein eigenes `melde` am Wächter und kein eigenes `beforeunload`", () => {
    const eigene = [...dateien("src/components"), ...dateien("src/app")]
      .filter((d) => !d.endsWith("ungespeichert.tsx"))
      .filter((d) => /waechter\.melde\(|["'`]beforeunload["'`]/.test(readFileSync(d, "utf8")));
    expect(eigene).toEqual([]);
  });
});
