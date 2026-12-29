import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Wächter (Paket „suche“): Was am unteren Rand klebt, meldet sich mit `data-klebt-unten`, damit die Leiste am Handy dort weicht
// (Regel in src/app/globals.css).

/** Dateien, die unten kleben dürfen: Blätter (<dialog>) und Rückmeldungen liegen über der Leiste, dazu die Leiste selbst. */
const DARUEBER = new Set(["components/ui/auswahl-fenster.tsx", "components/ui/aktions-menue.tsx", "components/ui/rueckmeldung.tsx", "components/rahmen/handy-leiste.tsx"]);

const dateien = readdirSync("src", { recursive: true, encoding: "utf8" })
  .map((p) => p.replaceAll("\\", "/"))
  .filter((p) => p.endsWith(".tsx") && !p.startsWith("generated/"))
  .map((p) => ({ p, t: readFileSync(join("src", p), "utf8") }));

describe("Leiste unten am Handy", () => {
  it("klebende Leisten tragen `data-klebt-unten`", () => {
    const funde = dateien.filter(({ p, t }) => !DARUEBER.has(p) && /["' ](sticky|fixed)( [^"'\n]*)? bottom-/.test(t) && !t.includes("data-klebt-unten"));
    expect(funde.map((f) => f.p)).toEqual([]);
  });
  it("steht nur im Rahmen der Verwaltung", () => {
    expect(dateien.filter(({ t }) => /<(HandyLeiste|SchnellsucheAnbieter)\b/.test(t)).map((f) => f.p)).toEqual(["components/rahmen/rahmen.tsx"]);
  });
});
