// Wächter (Paket „dateiansicht“): Dateien der App öffnen nur über `DateiVerweis` (src/components/ui/datei-verweis.tsx). Ein Link mit
// `target="_blank"` direkt auf eine `/api/`-Adresse ließe in der installierten App ohne Rückweg in der Datei hängen.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Der Baustein selbst und „In neuem Fenster öffnen“ in der Ansicht (nie in der installierten App). */
const ERLAUBT = new Set(["components/ui/datei-verweis.tsx", "components/datei/neues-fenster-knopf.tsx"]);

/**
 * Links in ein neues Fenster, deren Ziel nicht als Text dasteht: hier stehen die geprüften Ausdrücke, alle keine Datei der App.
 */
const GEPRUEFT = new Set(["q.adresse", "objekt.anzeigeUrl", "e.rundgangUrl", "t.href", "w.onlinedienst", "zustand.url"]);

const TAG = /<(?:Link|a|Verweis|ZeilenLink)\s(?:=>|[^>])*>/g;

/** Öffnende Link-Tags, die eine Datei der App direkt öffnen (oder deren Ziel sich nicht erkennen lässt). */
function direkteDateiLinks(quelltext: string): string[] {
  return [...quelltext.matchAll(TAG)]
    .map((m) => m[0])
    .filter((tag) => {
      const ausdruck = /\bhref=(?:"([^"]*)"|\{([\s\S]*?)\}(?=\s|\/?>))/.exec(tag);
      const ziel = (ausdruck?.[1] ?? ausdruck?.[2] ?? "").trim();
      const laedtHerunter = /[?&]download\b/.test(ziel) || /\sdownload(?=[\s=>/])/.test(tag);
      if (/["'`]?\/api\//.test(ziel)) return !laedtHerunter;
      // Neues Fenster mit einem Ziel, das nicht mit einer Seite der App beginnt
      return /_blank/.test(tag) && !laedtHerunter && !/^[`"']?\/(?!api\/)/.test(ziel) && !GEPRUEFT.has(ziel);
    });
}

describe("Dateien der App nur über DateiVerweis", () => {
  const dateien = readdirSync("src", { recursive: true, encoding: "utf8" })
    .map((p) => p.replaceAll("\\", "/"))
    .filter((p) => p.endsWith(".tsx") && !p.startsWith("generated/") && !p.includes(".test.") && !ERLAUBT.has(p));

  it("kein Link öffnet eine Datei-Route direkt", () => {
    const funde = dateien.flatMap((p) => direkteDateiLinks(readFileSync(join("src", p), "utf8")).map((t) => `${p}: ${t.replace(/\s+/g, " ").slice(0, 120)}`));
    expect(funde).toEqual([]);
  });

  it("kein `window.open`", () => {
    expect(dateien.filter((p) => /window\.open\(/.test(readFileSync(join("src", p), "utf8")))).toEqual([]);
  });

  it("erkennt die Fälle", () => {
    const schlecht = [
      '<a href={`/api/dokumente/${d.id}/datei`} target="_blank" rel="noopener">',
      '<Verweis href={`/api/mein/dokumente/${d.id}/datei`}>',
      '<a\n  href={datei}\n  target="_blank"\n>',
      '<Verweis href={`${basis}/${f.id}`} target="_blank">',
      '<a href={inline ? datei : `${datei}?x=1`} target={inline ? "_blank" : undefined}>',
    ];
    for (const s of schlecht) expect(direkteDateiLinks(s), s).toHaveLength(1);
    const gut = [
      '<a href={`/api/dokumente/${d.id}/datei?download=1`} className="x">',
      '<a href={`/api/finanzen/steuer-report?jahr=${j}`} download>',
      '<Verweis href={`/dokumente/${d.id}`} target="_blank">',
      '<Verweis href={q.adresse} target="_blank" rel="noopener noreferrer">',
      '<DateiVerweis href={`/api/dokumente/${d.id}/datei`}>',
    ];
    for (const g of gut) expect(direkteDateiLinks(g), g).toEqual([]);
  });
});
