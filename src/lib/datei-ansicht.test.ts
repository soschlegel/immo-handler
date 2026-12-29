import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ansichtZu, dateiAdressen, DATEI_ARTEN, hatRueckweg, oeffnetInAnsicht, pdfEinbettbar, type DateiBereich } from "./datei-ansicht";

const ANDROID = "Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Mobile/15E148 Safari/604.1";
const MAC = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.0 Safari/605.1.15";
const WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";

const ALLE = (Object.keys(DATEI_ARTEN) as DateiBereich[]).flatMap((bereich) =>
  Object.entries<{ api: string }>(DATEI_ARTEN[bereich]).map(([art, a]) => ({ bereich, art, ids: ["eins", "zwei", "drei", "vier"].slice(0, a.api.match(/\{\d\}/g)!.length) })),
);

describe("Tabelle der Datei-Arten", () => {
  it("baut die Adressen aus Art und Ids", () => {
    expect(dateiAdressen("verwaltung", "schreiben", ["i1", "s1"])).toEqual({
      api: "/api/interessenten/i1/schreiben/s1",
      download: "/api/interessenten/i1/schreiben/s1?download=1",
      ansicht: "/datei/schreiben/i1/s1",
      ersatz: "/interessenten/i1",
    });
    expect(dateiAdressen("mieter", "dokument", ["d1"])).toMatchObject({ api: "/api/mein/dokumente/d1/datei", ansicht: "/mein/datei/dokument/d1", ersatz: "/mein" });
    // Vorschau eines TIFF: heruntergeladen wird das Original
    expect(dateiAdressen("verwaltung", "vorschau", ["d1"])).toMatchObject({ api: "/api/dokumente/d1/vorschau", download: "/api/dokumente/d1/datei?download=1" });
  });

  it("Hin- und Rückweg stimmen für jede Art; der Bereich vermischt sich nicht", () => {
    for (const { bereich, art, ids } of ALLE) {
      const a = dateiAdressen(bereich, art, ids)!;
      expect(ansichtZu(a.api), `${bereich}/${art}`).toBe(a.ansicht);
      const mein = bereich === "mieter";
      expect([a.api.startsWith("/api/mein/"), a.ansicht.startsWith("/mein/"), a.ersatz.startsWith("/mein")]).toEqual([mein, mein, mein]);
      expect(a.ersatz.startsWith("/api")).toBe(false);
    }
  });

  it("kennt nur ihre Arten und saubere Ids", () => {
    for (const art of ["", "unbekannt", "constructor", "__proto__", "toString", "Dokument"]) expect(dateiAdressen("verwaltung", art, ["d1"]), art).toBeNull();
    expect(dateiAdressen("mieter", "nachweis", ["i1", "n1"])).toBeNull();
    expect(dateiAdressen("mieter", "eingang", ["e1"])).toBeNull();
    for (const ids of [[], ["a", "b"], [""], [".."], ["a/b"], ["a?x=1"], ["%2e%2e"], ["https:"], ["a\n"], ["x".repeat(65)]]) {
      expect(dateiAdressen("verwaltung", "dokument", ids), JSON.stringify(ids)).toBeNull();
    }
  });

  it("macht aus fremden und anderen Adressen keine Ansicht", () => {
    for (const href of [
      "https://boese.example/api/dokumente/d1/datei",
      "//boese.example/api/dokumente/d1/datei",
      "/api/dokumente/d1/datei?download=1",
      "/api/dokumente/../datei",
      "/api/dokumente/d1/datei/",
      "/api/v1/dokumente/d1/datei",
      "/api/uebergaben/u1/unterschrift/mieter",
      "/dokumente/d1",
      "javascript:alert(1)",
    ]) {
      expect(ansichtZu(href), href).toBeNull();
    }
  });

  it("jede Route, die eine Datei zum Anzeigen ausliefert, steht in der Tabelle", () => {
    /** ohne eigene Ansicht, mit Grund */
    const AUSNAHMEN = new Set([
      // Unterschrift: steht nur als Bild im Protokoll, kein Link darauf
      "/api/uebergaben/{0}/unterschrift/{1}",
      "/api/mein/uebergaben/{0}/unterschrift/{1}",
    ]);
    const bekannt = new Set([...ALLE.map(({ bereich, art }) => (DATEI_ARTEN[bereich] as Record<string, { api: string }>)[art].api), ...AUSNAHMEN]);
    const routen = readdirSync("src/app/api", { recursive: true, encoding: "utf8" })
      .map((p) => p.replaceAll("\\", "/"))
      .filter((p) => p.endsWith("route.ts") && !p.startsWith("v1/") && readFileSync(join("src/app/api", p), "utf8").includes("dateiAntwort("))
      .map((p) => {
        let i = 0;
        return `/api/${p.replace(/\/route\.ts$/, "").replace(/\[\w+\]/g, () => `{${i++}}`)}`;
      });
    expect(routen.length).toBeGreaterThan(0);
    expect(routen.filter((r) => !bekannt.has(r))).toEqual([]);
    expect([...bekannt].filter((r) => !routen.includes(r))).toEqual([]);
  });
});

describe("Ansicht oder neuer Tab", () => {
  it("installiert oder mit dem Finger bedient: Ansicht; am Rechner: neuer Tab", () => {
    expect(oeffnetInAnsicht({ installiert: true, fingerbedienung: true })).toBe(true);
    expect(oeffnetInAnsicht({ installiert: true, fingerbedienung: false })).toBe(true);
    expect(oeffnetInAnsicht({ installiert: false, fingerbedienung: true })).toBe(true);
    expect(oeffnetInAnsicht({ installiert: false, fingerbedienung: false })).toBe(false);
  });

  it("PDF nur am Rechner mit eingebautem Betrachter einbetten", () => {
    const u = (userAgent: string, pdfBetrachter: boolean | undefined = true, maxTouchPoints = 0) => pdfEinbettbar({ userAgent, pdfBetrachter, maxTouchPoints });
    expect(u(WINDOWS)).toBe(true);
    expect(u(MAC)).toBe(true);
    // Rechner mit Touch-Bildschirm
    expect(u(WINDOWS, true, 10)).toBe(true);
    expect(u(WINDOWS, false)).toBe(false);
    expect(pdfEinbettbar({ userAgent: WINDOWS, pdfBetrachter: undefined, maxTouchPoints: 0 })).toBe(false);
    expect(u(ANDROID, true, 5)).toBe(false);
    expect(u(IPHONE, true, 5)).toBe(false);
    // iPad gibt sich als Mac aus
    expect(u(MAC, true, 5)).toBe(false);
  });
});

describe("„Zurück“", () => {
  it("über den Verlauf, sonst zum Ersatzziel", () => {
    expect(hatRueckweg({ ueberLink: true, verlauf: undefined })).toBe(true);
    expect(hatRueckweg({ ueberLink: false, verlauf: true })).toBe(true);
    expect(hatRueckweg({ ueberLink: false, verlauf: false })).toBe(false);
    expect(hatRueckweg({ ueberLink: false, verlauf: undefined })).toBe(false);
  });
});
