import { describe, expect, it } from "vitest";
import { einladungsPfad, erzeugeEinladungsToken, hashToken, siehtAusWieToken } from "./einladungs-token";

describe("Einladungs-Token", () => {
  it("32 Byte Zufall als base64url, gespeichert nur als SHA-256", () => {
    const { token, hash } = erzeugeEinladungsToken();
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(Buffer.from(token, "base64url")).toHaveLength(32);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).toBe(hashToken(token));
    expect(hash).not.toContain(token);
    expect(erzeugeEinladungsToken().token).not.toBe(token);
  });

  it("feste Zufallsquelle → festes Token; Formprüfung", () => {
    const t = erzeugeEinladungsToken((n) => Buffer.alloc(n, 1));
    expect(t.token).toBe(Buffer.alloc(32, 1).toString("base64url"));
    expect(siehtAusWieToken(t.token)).toBe(true);
    expect(siehtAusWieToken(`${t.token}x`)).toBe(false);
    expect(siehtAusWieToken("../../etc")).toBe(false);
    expect(einladungsPfad(t.token)).toBe(`/einladung/${t.token}`);
  });
});
