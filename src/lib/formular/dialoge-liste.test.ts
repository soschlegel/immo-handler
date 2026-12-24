import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

// Wächter zur Richtlinie „keine großen Popups“ (Paket „detailfeld“): Jede Datei mit einem Dialog, Detailfeld oder einer
// Formularseite steht in docs/dialoge.md; so wird ein neues Formular bewusst eingestuft.

const QUELLE = join(process.cwd(), "src");
const BAUSTEIN = /<(FormularDialog|LoeschenDialog|Dialog|FormularFenster|FormularSeite|FormularSeitenRahmen)\b/;
/** Die Bausteine selbst */
const AUSGENOMMEN = new Set(["components/formular/detailfeld.tsx", "components/formular/formular-seite.tsx"]);

function dateien(ordner: string): string[] {
  return readdirSync(ordner).flatMap((name) => {
    const voll = join(ordner, name);
    if (statSync(voll).isDirectory()) return name === "generated" ? [] : dateien(voll);
    return name.endsWith(".tsx") ? [voll] : [];
  });
}

describe("docs/dialoge.md", () => {
  const liste = readFileSync(join(process.cwd(), "docs", "dialoge.md"), "utf8");
  it("nennt jede Datei mit einem Formular oder Dialog", () => {
    const fehlen = dateien(QUELLE)
      .filter((d) => BAUSTEIN.test(readFileSync(d, "utf8")))
      .map((d) => relative(QUELLE, d).split(sep).join("/"))
      .filter((d) => !AUSGENOMMEN.has(d))
      .filter((d) => !liste.includes(`\`${d.replace(/^components\//, "").replace("app/(app)/", "app/")}\``));
    expect(fehlen).toEqual([]);
  });
});
