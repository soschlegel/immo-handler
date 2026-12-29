// Die Funktionsdoku (scripts/funktionsdoku/) lässt sich setzen, ohne Server und mit Platzhaltern statt Bildern: Fehler in inhalt.mjs
// sollen nicht erst beim nächsten `npm run doku` auffallen (Paket „luecken“).

import { readFileSync } from "node:fs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { lesePdf, testPng } from "@/server/pdf/test-hilfe";
import { schreibeInhalt } from "../../scripts/funktionsdoku/inhalt.mjs";
import { neuesDokument } from "../../scripts/funktionsdoku/pdf.mjs";

const quelltext = (name: string) => readFileSync(join(process.cwd(), "scripts", "funktionsdoku", name), "utf8");

it("Funktionsdoku lässt sich setzen und enthält jeden Text aus inhalt.mjs", async () => {
  const bilder = await mkdtemp(join(tmpdir(), "immo-doku-"));
  try {
    // dieselben Bilder, die bilder.mjs aufnimmt
    for (const [, name] of quelltext("bilder.mjs").matchAll(/\["([a-z-]+)", ["`]\//g)) await writeFile(join(bilder, `${name}.png`), testPng(20, 60));
    await writeFile(join(bilder, "uebergabe-handy.png"), testPng(20, 60));
    const ziel = join(bilder, "doku.pdf");
    const s = neuesDokument({ ziel, bilder, titel: "Test" });
    schreibeInhalt(s, { version: "0", stand: "heute" });
    await s.ende();
    // ohne Leerraum und Bindestriche verglichen: Zeilen brechen auch mitten in „REST-API“ um
    const glatt = (t: string) => t.replace(/[\s-]+/g, "");
    const text = glatt((await lesePdf(await readFile(ziel))).text);
    const texte = [...quelltext("inhalt.mjs").matchAll(/^ +"(.{60,})",$/gm)].map((m) => JSON.parse(`"${m[1]}"`) as string);
    expect(texte.length).toBeGreaterThan(50);
    for (const t of texte) expect(text.includes(glatt(t)), t).toBe(true);
    for (const [, titel] of quelltext("inhalt.mjs").matchAll(/s\.titel\("([^"]+)"/g)) expect(text.split(glatt(titel)).length - 1, titel).toBe(1);
  } finally {
    await rm(bilder, { recursive: true, force: true });
  }
});
