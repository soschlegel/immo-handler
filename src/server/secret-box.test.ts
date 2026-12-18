import { describe, expect, it } from "vitest";
import { entschluesseln, verschluesseln } from "./secret-box";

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
  });
});
