import { afterEach, describe, expect, it, vi } from "vitest";
import { aktuelleSchluesselbasis, entschluesseln, lesbareSchluesselbasen, verschluesseln } from "./secret-box";

const GEHEIM = "test-geheimnis-mit-genug-laenge-0123456789";

describe("secret-box", () => {
  it("entschlüsselt, was es verschlüsselt hat (auch Umlaute)", () => {
    const box = verschluesseln("Refresh-Token äöü ß", "gmail", GEHEIM);
    expect(box.startsWith("v1.")).toBe(true);
    expect(box).not.toContain("Refresh");
    expect(entschluesseln(box, "gmail", GEHEIM)).toBe("Refresh-Token äöü ß");
  });

  it("verwendet je Aufruf einen neuen IV", () => {
    expect(verschluesseln("x", "gmail", GEHEIM)).not.toBe(verschluesseln("x", "gmail", GEHEIM));
  });

  it("scheitert mit anderem Zweck", () => {
    const box = verschluesseln("geheim", "gmail", GEHEIM);
    expect(() => entschluesseln(box, "anderer-zweck", GEHEIM)).toThrow();
  });

  it("scheitert mit anderem Geheimnis", () => {
    const box = verschluesseln("geheim", "gmail", GEHEIM);
    expect(() => entschluesseln(box, "gmail", "anderes-geheimnis")).toThrow();
  });

  it("erkennt Manipulation", () => {
    const box = verschluesseln("geheim", "gmail", GEHEIM);
    const teile = box.split(".");
    const chiffre = Buffer.from(teile[3], "base64url");
    chiffre[0] ^= 1;
    teile[3] = chiffre.toString("base64url");
    expect(() => entschluesseln(teile.join("."), "gmail", GEHEIM)).toThrow();
  });

  it("lehnt unbekannte Formate ab", () => {
    expect(() => entschluesseln("v2.a.b.c", "gmail", GEHEIM)).toThrow("Unbekanntes Format.");
    expect(() => entschluesseln("kaputt", "gmail", GEHEIM)).toThrow("Unbekanntes Format.");
  });

  it("verlangt ein Geheimnis", () => {
    expect(() => verschluesseln("x", "gmail", "")).toThrow("AUTH_SECRET");
    expect(() => entschluesseln(verschluesseln("x", "gmail", GEHEIM), "gmail", [])).toThrow("AUTH_SECRET");
  });
});

describe("secret-box: Schlüsselbasis GEHEIMNIS_SCHLUESSEL", () => {
  const ALT = "altes-auth-secret-0123456789";
  const NEU = "neuer-geheimnis-schluessel-0123456789";

  afterEach(() => vi.unstubAllEnvs());

  it("nimmt GEHEIMNIS_SCHLUESSEL, wenn gesetzt, sonst AUTH_SECRET", () => {
    expect(aktuelleSchluesselbasis({ AUTH_SECRET: ALT })).toBe(ALT);
    expect(aktuelleSchluesselbasis({ AUTH_SECRET: ALT, GEHEIMNIS_SCHLUESSEL: "" })).toBe(ALT);
    expect(aktuelleSchluesselbasis({ AUTH_SECRET: ALT, GEHEIMNIS_SCHLUESSEL: NEU })).toBe(NEU);
    expect(lesbareSchluesselbasen({ AUTH_SECRET: ALT })).toEqual([ALT]);
    expect(lesbareSchluesselbasen({ AUTH_SECRET: ALT, GEHEIMNIS_SCHLUESSEL: NEU })).toEqual([NEU, ALT]);
    expect(lesbareSchluesselbasen({ AUTH_SECRET: NEU, GEHEIMNIS_SCHLUESSEL: NEU })).toEqual([NEU]);
  });

  it("ohne GEHEIMNIS_SCHLUESSEL wie bisher mit AUTH_SECRET", () => {
    vi.stubEnv("AUTH_SECRET", ALT);
    vi.stubEnv("GEHEIMNIS_SCHLUESSEL", "");
    const box = verschluesseln("token", "gmail");
    expect(entschluesseln(box, "gmail", ALT)).toBe("token");
  });

  it("Wechsel: alte Werte bleiben lesbar, neue werden mit GEHEIMNIS_SCHLUESSEL verschlüsselt", () => {
    vi.stubEnv("AUTH_SECRET", ALT);
    vi.stubEnv("GEHEIMNIS_SCHLUESSEL", "");
    const alt = verschluesseln("altes token", "gmail");

    vi.stubEnv("GEHEIMNIS_SCHLUESSEL", NEU);
    expect(entschluesseln(alt, "gmail")).toBe("altes token");
    const neu = verschluesseln("neues token", "gmail");
    expect(entschluesseln(neu, "gmail", NEU)).toBe("neues token");
    expect(() => entschluesseln(neu, "gmail", ALT)).toThrow();
    expect(entschluesseln(neu, "gmail")).toBe("neues token");
  });

  it("scheitert, wenn weder neuer noch alter Schlüssel passt", () => {
    const fremd = verschluesseln("x", "gmail", "ganz-anderes-geheimnis");
    vi.stubEnv("AUTH_SECRET", ALT);
    vi.stubEnv("GEHEIMNIS_SCHLUESSEL", NEU);
    expect(() => entschluesseln(fremd, "gmail")).toThrow();
  });
});
