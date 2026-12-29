import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { istMieterweg, mieterAdresse, mieterUrlFehler, mieterwegeHier, zielUnterMieterAdresse } from "./mieter-image";

const TOKEN = "a".repeat(43);

describe("Mieter-Adresse (MIETER_URL)", () => {
  beforeEach(() => void vi.stubEnv("MIETER_IMAGE", "nein"));
  afterEach(() => void vi.unstubAllEnvs());

  it("ohne Einstellung bleibt alles in der Verwaltung", () => {
    vi.stubEnv("MIETER_URL", "");
    expect([mieterAdresse(), mieterwegeHier()]).toEqual([null, true]);
  });

  it("gesetzt: Verwaltung und Worker nennen sie, die Wege der Mieter enden dort; das Mieter-Image selbst nimmt sie immer an", () => {
    vi.stubEnv("MIETER_URL", "https://mieter.example.org/");
    expect([mieterAdresse(), mieterwegeHier()]).toEqual(["https://mieter.example.org", false]);
    vi.stubEnv("MIETER_IMAGE", "ja");
    expect([mieterAdresse(), mieterwegeHier()]).toEqual([null, true]);
  });

  it("prüft die Adresse: https, ohne Pfad und Zugangsdaten, anderer Rechnername als die Verwaltung", () => {
    const fehler = (MIETER_URL: string, produktion = true) => mieterUrlFehler({ MIETER_URL, AUTH_URL: "https://verwaltung.example.org" }, produktion);
    for (const gut of ["", "https://mieter.example.org", "https://mieter.example.org/", " https://mieter.example.org:8443 "]) expect(fehler(gut), gut).toBeNull();
    for (const [url, meldung] of [
      ["mieter.example.org", /vollständige Adresse/],
      ["http://mieter.example.org", /https/],
      ["http://localhost:3011", /https/],
      ["javascript:alert(1)", /https/],
      ["https://mieter.example.org/mein", /ohne Pfad/],
      ["https://mieter.example.org/?a=1", /ohne Pfad/],
      ["https://a:b@mieter.example.org", /ohne Pfad/],
      ["https://verwaltung.example.org", /anderen Rechnernamen/],
      ["https://verwaltung.example.org:8443", /anderen Rechnernamen/],
    ] as const) expect(fehler(url), url).toMatch(meldung);
    expect(fehler("http://127.0.0.1:3011", false)).toBeNull();
    expect(fehler("http://mieter.example.org", false)).toMatch(/https/);
  });

  it("erkennt die Wege der Mieter und Interessenten und nur diese", () => {
    for (const p of ["/mein", "/mein/x/schaeden/neu", "/api/mein/dokumente/x/datei", `/angaben/${TOKEN}`, `/einladung/${TOKEN}`, "/einladung", "/ansicht/x"]) expect(istMieterweg(p), p).toBe(true);
    for (const p of ["/", "/anmelden", "/meine", "/mietverhaeltnisse/x", "/api/v1/mein", "/interessenten/links", "/datenschutz", "/api/mcp"]) expect(istMieterweg(p), p).toBe(false);
  });

  it("übernimmt nur eigene Wege in die neue Adresse", () => {
    const basis = "https://mieter.example.org";
    expect(zielUnterMieterAdresse(basis, `/angaben/${TOKEN}`)).toBe(`${basis}/angaben/${TOKEN}`);
    expect(zielUnterMieterAdresse(basis, "/mein/abc/schaeden/neu")).toBe(`${basis}/mein/abc/schaeden/neu`);
    for (const p of ["/angaben/kurz", "//boese.example.org", "/mein/../x", "/mein/%2e%2e", "@boese.example.org", "/mein/x?y=1", `/einladung/${TOKEN}/x`]) expect(zielUnterMieterAdresse(basis, p), p).toBe(basis);
  });
});
