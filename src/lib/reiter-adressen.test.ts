// Wächter: Verweise auf Reiter von Wohnobjekt, Einheit und Mietverhältnis entstehen nur über `…ReiterHref` und `…AbschnittHref`; deren
// Argumente prüft der Compiler. So nennt kein Verweis eine frühere oder erfundene Id.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EINHEIT_ABSCHNITTE, EINHEIT_FORMULARE, EINHEIT_REITER } from "./einheit-reiter";
import { MV_ABSCHNITTE, MV_REITER } from "./mietverhaeltnis-reiter";
import { OBJEKT_ABSCHNITTE, OBJEKT_REITER } from "./objekt-reiter";

function dateien(ordner: string): string[] {
  return readdirSync(ordner, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === "generated" ? [] : dateien(join(ordner, e.name))) : /\.(tsx?|mjs)$/.test(e.name) ? [join(ordner, e.name)] : []));
}
const lies = (d: string) => readFileSync(d, "utf8");
const QUELLEN = [...dateien("src"), ...dateien("scripts")].filter((d) => !/\.test\.tsx?$/.test(d));

const GUELTIG: Record<string, readonly string[]> = { wohnobjekte: OBJEKT_REITER, wohnungen: EINHEIT_REITER, mietverhaeltnisse: MV_REITER };
const ADRESSE = /\/(wohnobjekte|wohnungen|mietverhaeltnisse)\/(?:\$\{[^}`]*\}|[\w-]+)\?(?:[^\s"'`#]*&)?reiter=([\w-]+)/g;

describe("Adressen der Reiter im Code", () => {
  it("in der App nur über die Funktionen, in Skripten mit geltender Id", () => {
    const fest = QUELLEN.flatMap((d) => [...lies(d).matchAll(ADRESSE)].map((m) => ({ datei: d, seite: m[1], reiter: m[2] })));
    expect(fest.filter((x) => x.datei.startsWith("src"))).toEqual([]);
    expect(fest.length).toBeGreaterThan(0);
    for (const x of fest) expect(GUELTIG[x.seite], `${x.datei}: ${x.reiter}`).toContain(x.reiter);
  });

  it.each([
    ["wohnobjekte", OBJEKT_ABSCHNITTE, OBJEKT_REITER],
    ["wohnungen", EINHEIT_ABSCHNITTE, EINHEIT_REITER],
    ["mietverhaeltnisse", MV_ABSCHNITTE, MV_REITER],
  ] as const)("%s: jeder Abschnitt steht auf der Seite, jeder Reiter hat Inhalt", (seite, abschnitte, reiter) => {
    const text = [...dateien(join("src/app/(app)", seite, "[id]")), "src/components/interessenten/interessenten-am-ort.tsx"].map(lies).join("\n");
    for (const a of Object.keys(abschnitte)) expect(text.includes(`id="${a}"`), a).toBe(true);
    for (const r of reiter) expect(text.includes(`case "${r}":`), r).toBe(true);
  });

  it("jedes Formular mit Adresse an der Einheit führt zu seinem Abschnitt", () => {
    const ordner = ["aufgaben", "dokumente", "finanzen", "neuvermietung", "vertraege", "zaehler"];
    const namen = ordner.flatMap((o) => dateien(join("src/components", o))).flatMap((d) => [...lies(d).matchAll(/adresse=(?:"([a-z-]+)-neu"|\{formularName\((?:[^"()]*\? "[a-z]+" : )?"([a-z]+)")/g)].map((m) => m[1] ?? m[2]));
    expect(namen).toEqual(expect.arrayContaining(["darlehen", "zaehler", "aufgabe", "buchung"]));
    // „Anfahrt erfassen“ steht im Kopf jedes Reiters.
    expect(namen.filter((n) => !(n in EINHEIT_FORMULARE) && n !== "anfahrt")).toEqual([]);
  });
});
