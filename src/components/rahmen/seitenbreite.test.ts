import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";
import { SEITEN_KLASSE, seitenbreite, SEITENBREITEN, STANDARD_SEITENBREITE } from "./seitenbreite";

const WURZEL = join(process.cwd(), "src", "app", "(app)");

/** Alle Seiten unter src/app/(app) mit ihrem Ordner als Schlüssel (`/wohnobjekte/[id]`). */
function seiten(ordner = WURZEL): string[] {
  return readdirSync(ordner).flatMap((name) => {
    const voll = join(ordner, name);
    if (statSync(voll).isDirectory()) return seiten(voll);
    return name === "page.tsx" ? [`/${relative(WURZEL, ordner).split(sep).filter(Boolean).join("/")}`] : [];
  });
}

describe("Seitenbreite", () => {
  it("jede Seite hat genau eine Stufe, und keine Stufe gehört zu einer verschwundenen Seite", () => {
    expect(Object.keys(SEITENBREITEN).sort()).toEqual(seiten().sort());
  });

  it("findet die Stufe jeder Seite über ihre Adresse", () => {
    for (const [pfad, breite] of Object.entries(SEITENBREITEN)) {
      expect(seitenbreite(pfad.replace(/\[[^\]]+\]/g, "cmy0abc")), pfad).toBe(breite);
    }
  });

  it("zieht feste Ordnernamen den Platzhaltern vor und verträgt einen Schrägstrich am Ende", () => {
    expect(seitenbreite("/postfach/bereinigen")).toBe("breit");
    expect(seitenbreite("/postfach/cmy0abc")).toBe("standard");
    expect(seitenbreite("/mieter/")).toBe("breit");
  });

  it("nimmt für unbekannte Adressen die Vorgabe", () => {
    expect(seitenbreite("/gibt-es-nicht")).toBe(STANDARD_SEITENBREITE);
    expect(seitenbreite("/mieter/gibt/es/nicht")).toBe("standard");
  });

  it("jede Klasse der Stufen steht in globals.css", () => {
    const css = readFileSync(join(process.cwd(), "src", "app", "globals.css"), "utf8");
    for (const klasse of new Set(Object.values(SEITEN_KLASSE).flatMap((k) => k.split(" ")))) {
      expect(css).toContain(`.${klasse} `);
    }
  });
});
