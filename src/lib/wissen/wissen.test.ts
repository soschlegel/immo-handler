// Artikel des Bereichs „Wissen“ (Paket „wissen“): Pflichtangaben, Verweise und Zerlegung der Texte.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { HILFE_ABSCHNITTE } from "@/app/(app)/hilfe/abschnitte";
import { leseDatum } from "@/lib/datum";
import { WISSEN_ARTIKEL } from "./artikel";
import { alsText, artikelTeile, bloecke, notizTeile, ohneAuszeichnung, suchText } from "./text";
import { WISSEN_HINWEIS, WISSEN_THEMEN } from "./typ";
import { findeArtikel, nachThemen, notizHref, pruefungFaellig } from "./wissen";

const ANKER = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const tag = (iso: string) => leseDatum(iso)!;

describe("Artikel", () => {
  it("haben eindeutige Ids, und jede Datei im Ordner steht in der Liste", () => {
    const ids = WISSEN_ARTIKEL.map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(ANKER);
    const dateien = readdirSync("src/lib/wissen/artikel").filter((d) => d !== "index.ts").map((d) => d.replace(/\.ts$/, ""));
    expect([...ids].sort()).toEqual(dateien.sort());
  });

  it("haben Stand, Kurzfassung, Abschnitte und mindestens eine Quelle mit Fundstelle, amtlicher Adresse und Lesedatum", () => {
    const AMTLICH = ["www.gesetze-im-internet.de", "dserver.bundestag.de", "www.bundestag.de", "www.bundesgerichtshof.de"];
    const fehler: string[] = [];
    for (const a of WISSEN_ARTIKEL) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(a.stand) || !leseDatum(a.stand)) fehler.push(`${a.id}: Stand`);
      if (!a.titel.trim() || !a.kurz.trim()) fehler.push(`${a.id}: Titel oder Kurzfassung`);
      if (a.quellen.length === 0) fehler.push(`${a.id}: keine Quelle`);
      for (const q of a.quellen) {
        if (!q.bezeichnung.trim() || !q.fundstelle.trim()) fehler.push(`${a.id}: Quelle ohne Bezeichnung oder Fundstelle`);
        if (!URL.canParse(q.adresse) || !AMTLICH.includes(new URL(q.adresse).hostname)) fehler.push(`${a.id}: Adresse ${q.adresse}`);
        if (!leseDatum(q.gelesenAm) || q.gelesenAm < a.stand) fehler.push(`${a.id}: ${q.bezeichnung} vor dem Stand gelesen`);
      }
      const anker = a.abschnitte.map((x) => x.id);
      if (new Set([...anker, "quellen", "notizen"]).size !== anker.length + 2 || !anker.every((x) => ANKER.test(x))) fehler.push(`${a.id}: Anker`);
      if (!anker.includes("app") || !anker.includes("offen")) fehler.push(`${a.id}: „Was die App dazu kann“ oder „Was offen ist“ fehlt`);
      if (a.abschnitte.some((x) => !x.titel.trim() || !x.text.trim())) fehler.push(`${a.id}: leerer Abschnitt`);
    }
    expect(fehler).toEqual([]);
  });

  it("jeder im Text genannte Paragraf steht in den Quellen (oder ist ausdrücklich nicht behandelt)", () => {
    // Nur erwähnt, nicht ausgelegt; der Text sagt es dort.
    const ERWAEHNT: Record<string, string[]> = { eigentuemerwechsel: ["577"], "mieterhoehung-vergleichsmiete": ["559"], "index-und-staffelmiete": ["558"], "co2-kosten": ["43"] };
    const fehler = WISSEN_ARTIKEL.flatMap((a) => {
      const quellen = a.quellen.map((q) => q.bezeichnung + " " + q.fundstelle).join(" ");
      const genannt = new Set([...suchText(a).matchAll(/§§? (\d+[a-z]?)/g)].map((m) => m[1]));
      return [...genannt].filter((p) => !new RegExp(`§§? ${p}\\b`).test(quellen) && !ERWAEHNT[a.id]?.includes(p)).map((p) => `${a.id}: § ${p}`);
    });
    expect(fehler).toEqual([]);
  });

  it("jedes im Text genannte Urteil steht in den Quellen", () => {
    const fehler = WISSEN_ARTIKEL.flatMap((a) => [...suchText(a).matchAll(/[IVX]+ Z[RB] \d+\/\d+/g)].map((m) => m[0]).filter((az) => !a.quellen.some((q) => q.bezeichnung.includes(az))).map((az) => `${a.id}: ${az}`));
    expect(fehler).toEqual([]);
  });

  it("jedes Thema ist belegt", () => {
    expect(nachThemen().map((t) => t.id)).toEqual(WISSEN_THEMEN.map((t) => t.id));
    for (const t of nachThemen()) expect(t.artikel.length, t.id).toBeGreaterThan(0);
  });

  it("verlinken nur auf vorhandene Seiten, Artikel und Hilfe-Abschnitte; keine unverarbeitete Auszeichnung", () => {
    const hilfe = HILFE_ABSCHNITTE.map((h) => h.id);
    const fehler: string[] = [];
    for (const a of WISSEN_ARTIKEL)
      for (const x of a.abschnitte) {
        if (/\*\*|\]\(|</.test(ohneAuszeichnung(x.text))) fehler.push(`${a.id}#${x.id}: Auszeichnung`);
        for (const z of bloecke(x.text).flatMap((b) => (b.art === "liste" ? b.punkte : b.zeilen)))
          for (const t of artikelTeile(z)) {
            if (t.art !== "link") continue;
            const [pfad, anker] = t.href.split("?")[0].split("#");
            const ok = pfad === "/hilfe" ? !!anker && hilfe.includes(anker) : pfad.startsWith("/wissen/") ? !!findeArtikel(pfad.slice(8)) : existsSync(join("src/app/(app)", pfad, "page.tsx"));
            if (!ok) fehler.push(`${a.id}#${x.id}: ${t.href}`);
          }
      }
    expect(fehler).toEqual([]);
  });

  it("die Verweise „Mehr dazu im Wissen“ führen auf vorhandene Artikel und bleiben eine Handvoll", () => {
    const dateien = readdirSync("src", { recursive: true, encoding: "utf8" }).filter((p) => p.endsWith(".tsx") && !p.includes("mehr-im-wissen"));
    const stellen = dateien.map((p) => readFileSync(join("src", p), "utf8")).filter((t) => t.includes("<MehrImWissen"));
    expect(stellen.length).toBeGreaterThan(0);
    expect(stellen.length).toBeLessThanOrEqual(8);
    for (const t of stellen) for (const m of t.matchAll(/"\/wissen\/([^"#]+)/g)) expect(findeArtikel(m[1]), m[1]).toBeDefined();
  });

  it("als Text: Hinweis, Stand und Quellen stehen dabei", () => {
    const t = alsText(findeArtikel("kaution")!);
    expect(t).toContain(WISSEN_HINWEIS);
    expect(t).toMatch(/Stand \d{2}\.\d{2}\.\d{4}/);
    expect(t).toMatch(/Quellen\n- § 551 BGB.*__551\.html, gelesen am/);
    expect(t).not.toContain("**");
  });
});

describe("Texte", () => {
  it("zerlegt Absätze mit Zeilenumbruch und Listen", () => {
    expect(bloecke("Amt\nStraße 1\n\n- eins\n* zwei\nweiter")).toEqual([
      { art: "absatz", zeilen: ["Amt", "Straße 1"] },
      { art: "liste", punkte: ["eins", "zwei"] },
      { art: "absatz", zeilen: ["weiter"] },
    ]);
  });

  it("Notizen: nur http(s)-Adressen werden Links, Satzzeichen bleiben draußen; HTML und Markdown bleiben Text", () => {
    expect(notizTeile("Siehe https://example.org/a_(b)?x=1. Ende")).toEqual([
      { art: "text", text: "Siehe " },
      { art: "link", text: "https://example.org/a_(b)?x=1", href: "https://example.org/a_(b)?x=1" },
      { art: "text", text: ". Ende" },
    ]);
    expect(notizTeile("(https://example.org/x).")[1]).toMatchObject({ href: "https://example.org/x" });
    for (const t of ["javascript:alert(1)", "<b>x</b>", "[x](/y)", "**x**", "data:text/html,x", "https://"]) expect(notizTeile(t), t).toEqual([{ art: "text", text: t }]);
  });

  it("Artikel: Verweise nur auf Seiten der App", () => {
    expect(artikelTeile("**a** [b](/c) [d](https://x.example) [e](//x.example)")).toEqual([
      { art: "fett", text: "a" },
      { art: "text", text: " " },
      { art: "link", text: "b", href: "/c" },
      { art: "text", text: " [d](https://x.example) [e](//x.example)" },
    ]);
  });
});

describe("Notizen", () => {
  it("„prüfen am“ gilt ab dem Tag danach als überschritten", () => {
    expect(pruefungFaellig(null, tag("2027-01-01"))).toBe(false);
    expect(pruefungFaellig(tag("2026-12-31"), tag("2026-12-31"))).toBe(false);
    expect(pruefungFaellig(tag("2026-12-31"), tag("2027-01-01"))).toBe(true);
  });

  it("stehen an ihrem Artikel, ohne oder nach dessen Wegfall in der Übersicht", () => {
    expect(notizHref({ id: "n", artikelId: "kaution" })).toBe("/wissen/kaution#notiz-n");
    expect(notizHref({ id: "n", artikelId: null })).toBe("/wissen#notiz-n");
    expect(notizHref({ id: "n", artikelId: "gibt-es-nicht" })).toBe("/wissen#notiz-n");
  });
});
