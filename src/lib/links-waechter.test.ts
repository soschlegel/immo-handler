// Wächter (Paket „ansicht“): Links sehen überall gleich aus. Textlinks und Zeilenlinks entstehen nur über `Verweis` und `ZeilenLink`
// (src/components/ui/verweis.tsx, Regeln in docs/entwurf.md, Abschnitt 6 „Links und Aktionen“), nie über eigene Klassen an `Link` oder `a`.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DATEIEN = readdirSync("src", { recursive: true, encoding: "utf8" })
  .map((p) => p.replaceAll("\\", "/"))
  .filter((p) => p.endsWith(".tsx") && !p.startsWith("generated/") && !p.includes(".test.") && p !== "components/ui/verweis.tsx");

/** Öffnende Tags von `Link` und `a`; `=>` in Attributen beendet das Tag nicht. */
const TAG = /<(?:Link|a|DateiVerweis)\s(?:=>|[^>])*>/g;
/** Große Fläche mit Symbol statt eines Bildes (Grundriss als PDF) */
const AUSNAHMEN = new Set(["components/expose/expose-teile.tsx"]);

describe("Links nur über die Bausteine", () => {
  const texte = DATEIEN.map((p) => ({ p, t: readFileSync(join("src", p), "utf8") }));

  it("keine eigenen Textlink-Klassen", () => {
    const funde = texte.flatMap(({ p, t }) => (AUSNAHMEN.has(p) ? [] : [...t.matchAll(TAG)].filter((m) => /underline|text-akzent[ "]|after:inset-0/.test(m[0])).map((m) => `${p}: ${m[0].slice(0, 90)}`)));
    expect(funde).toEqual([]);
  });

  it("Telefon- und E-Mail-Links bekommen ihr Symbol", () => {
    const funde = texte.flatMap(({ p, t }) => [...t.matchAll(TAG)].filter((m) => /mailto:|tel:|telefonHref/.test(m[0])).map(() => p));
    expect(funde).toEqual([]);
  });

  it("`data-linkzeile` steht nur, wo es einen Zeilenlink gibt", () => {
    expect(texte.filter(({ t }) => /\bdata-linkzeile\b/.test(t) && !t.includes("<ZeilenLink")).map(({ p }) => p)).toEqual([]);
  });
});
