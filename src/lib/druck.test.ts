// Ausdruck: Aufklapper öffnen und zurückstellen, Vermerk gekürzter Listen; Regeln in globals.css, die leicht still verloren gehen.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { nichtGedruckt, oeffneFuerDruck } from "./druck";

describe("oeffneFuerDruck", () => {
  it("öffnet nur Geschlossenes und schließt danach genau das wieder", () => {
    const [a, b, c] = [{ open: false }, { open: true }, { open: false }];
    const zurueck = oeffneFuerDruck({ querySelectorAll: () => [a, b, c].filter((d) => !d.open) });
    expect([a.open, b.open, c.open]).toEqual([true, true, true]);
    zurueck();
    expect([a.open, b.open, c.open]).toEqual([false, true, false]);
  });

  it("lässt zu, was nicht gedruckt wird", () => {
    let auswahl = "";
    oeffneFuerDruck({ querySelectorAll: (a) => ((auswahl = a), []) });
    expect(auswahl).toBe("details:not([open], [data-nicht-drucken], [data-nicht-drucken] *)");
  });
});

describe("nichtGedruckt", () => {
  it("nennt die Zahl, ohne Rest nichts", () => {
    expect(nichtGedruckt(0)).toBeUndefined();
    expect(nichtGedruckt(1)).toBe("1 weiterer Eintrag nicht gedruckt");
    expect(nichtGedruckt(12, "weiteres Jahr", "weitere Jahre")).toBe("12 weitere Jahre nicht gedruckt");
  });
});

describe("globals.css", () => {
  const css = readFileSync(join(process.cwd(), "src", "app", "globals.css"), "utf8").replaceAll("\r\n", "\n");

  it("die dunklen Farben gelten nur am Bildschirm", () => {
    expect(css).toMatch(/@media screen \{\n {2}\.dark \{/);
    expect(css).not.toMatch(/^\.dark \{/m);
  });
});
