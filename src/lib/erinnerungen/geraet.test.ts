import { describe, expect, it } from "vitest";
import { geraeteName, geraeteZustand, type GeraeteLage } from "./geraet";

const lage = (x: Partial<GeraeteLage> = {}): GeraeteLage => ({ unterstuetzt: true, ios: false, installiert: false, registriert: true, erlaubnis: "default", angemeldet: false, ...x });

describe("Mitteilungen am Gerät aus Sicht des Browsers", () => {
  it("Gerätename aus dem User-Agent", () => {
    expect(geraeteName("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36")).toBe("Chrome auf Android");
    expect(geraeteName("Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1")).toBe("Safari auf iPhone");
    expect(geraeteName("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0")).toBe("Edge auf Windows");
    expect(geraeteName("Mozilla/5.0 (Macintosh; Intel Mac OS X 14.6; rv:133.0) Gecko/20100101 Firefox/133.0")).toBe("Firefox auf Mac");
    expect(geraeteName("")).toBe("Browser");
  });

  it("Zustand mit nächstem Schritt: iPhone ohne Installation, nicht möglich, ohne Dienst, blockiert, an, aus", () => {
    expect(geraeteZustand(lage({ ios: true, unterstuetzt: false }))).toBe("ios-installieren");
    expect(geraeteZustand(lage({ ios: true, installiert: true, angemeldet: true, erlaubnis: "granted" }))).toBe("an");
    expect(geraeteZustand(lage({ unterstuetzt: false }))).toBe("nicht-moeglich");
    expect(geraeteZustand(lage({ registriert: false }))).toBe("ohne-dienst");
    expect(geraeteZustand(lage({ erlaubnis: "denied", angemeldet: true }))).toBe("blockiert");
    expect(geraeteZustand(lage({ erlaubnis: "granted" }))).toBe("aus");
    expect(geraeteZustand(lage({ erlaubnis: "default", angemeldet: true }))).toBe("aus");
  });
});
