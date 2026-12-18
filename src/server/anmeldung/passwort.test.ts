import { describe, expect, it } from "vitest";
import { hashPasswort, leseHash, PASSWORT_MAX, platzhalterHash, pruefePasswort, pruefePasswortRegeln, STANDARD_PARAMETER } from "./passwort";

describe("Passwort-Regeln", () => {
  it("mindestens 12, höchstens 200 Zeichen, nicht gleich der E-Mail", () => {
    expect(pruefePasswortRegeln("kurz", null)).toMatch(/mindestens 12/);
    expect(pruefePasswortRegeln("a".repeat(11), null)).toMatch(/mindestens 12/);
    expect(pruefePasswortRegeln("a".repeat(12), null)).toBeNull();
    expect(pruefePasswortRegeln("a".repeat(PASSWORT_MAX), null)).toBeNull();
    expect(pruefePasswortRegeln("a".repeat(PASSWORT_MAX + 1), null)).toMatch(/höchstens 200/);
    expect(pruefePasswortRegeln("Mieterin@Example.com", "mieterin@example.com")).toMatch(/E-Mail/);
    expect(pruefePasswortRegeln("ein langer satz aus wörtern", "mieterin@example.com")).toBeNull();
  });

  it("zählt Zeichen, nicht Bytes (Umlaute, Emoji)", () => {
    expect(pruefePasswortRegeln("ääääääääääää", null)).toBeNull();
    expect(pruefePasswortRegeln("🔑".repeat(11), null)).toMatch(/mindestens/);
  });
});

describe("Passwort-Hash (Argon2id)", () => {
  it("Format mit Parametern, Salz und Hash; jedes Mal anderes Salz", async () => {
    const a = await hashPasswort("richtig-langes-passwort");
    const b = await hashPasswort("richtig-langes-passwort");
    expect(a).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$[A-Za-z0-9+/]{22}\$[A-Za-z0-9+/]{43}$/);
    expect(a).not.toBe(b);
    expect(a).not.toContain("richtig-langes-passwort");
    expect(leseHash(a)?.parameter).toEqual(STANDARD_PARAMETER);
  });

  it("prüft richtig und falsch", async () => {
    const h = await hashPasswort("richtig-langes-passwort");
    expect(await pruefePasswort("richtig-langes-passwort", h)).toBe(true);
    expect(await pruefePasswort("richtig-langes-passworT", h)).toBe(false);
    expect(await pruefePasswort("", h)).toBe(false);
  });

  it("liest die Parameter aus dem Hash (andere Parameter bleiben prüfbar)", async () => {
    const p = { memory: 8_192, passes: 1, parallelism: 1 };
    const h = await hashPasswort("anderes-passwort-xy", p);
    expect(h).toContain("$m=8192,t=1,p=1$");
    expect(leseHash(h)?.parameter).toEqual(p);
    expect(await pruefePasswort("anderes-passwort-xy", h)).toBe(true);
  });

  it("lehnt unbekannte Formate und absurde Parameter ab", async () => {
    const h = await hashPasswort("richtig-langes-passwort");
    expect(leseHash("klartext")).toBeNull();
    expect(leseHash(h.replace("argon2id", "argon2i"))).toBeNull();
    expect(leseHash(h.replace("m=19456", "m=99999999"))).toBeNull();
    expect(leseHash(h.replace("t=2", "t=0"))).toBeNull();
    expect(await pruefePasswort("richtig-langes-passwort", "klartext")).toBe(false);
  });

  it("zu lange Eingaben passen nie (werden nur gekürzt gerechnet)", async () => {
    const lang = "x".repeat(PASSWORT_MAX);
    const h = await hashPasswort(lang);
    expect(await pruefePasswort(lang, h)).toBe(true);
    expect(await pruefePasswort(`${lang}y`, h)).toBe(false);
  });

  it("Platzhalter-Hash für unbekannte Adressen hat dieselben Parameter", async () => {
    const p = await platzhalterHash();
    expect(leseHash(p)?.parameter).toEqual(STANDARD_PARAMETER);
    expect(await pruefePasswort("irgendwas-langes", p)).toBe(false);
  });
});
