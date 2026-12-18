import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verdeckeTokens } from "./http";
import { entpackeCookie, erzeugePkce, erzeugeState, GMAIL_SCOPE, packeCookie, pkceChallenge, pruefeCallback, zustimmungsUrl } from "./oauth";

const GEHEIM = "test-geheimnis-für-cookies";

describe("PKCE", () => {
  it("Verifier hat 43 Zeichen base64url, Challenge = base64url(SHA-256)", () => {
    const { verifier, challenge } = erzeugePkce();
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(challenge).toBe(createHash("sha256").update(verifier).digest("base64url"));
  });

  it("Beispiel aus RFC 7636", () => {
    expect(pkceChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  });

  it("state ist zufällig", () => {
    expect(erzeugeState()).not.toBe(erzeugeState());
    expect(erzeugeState()).toMatch(/^[A-Za-z0-9_-]{32}$/);
  });
});

describe("zustimmungsUrl", () => {
  it("nur gmail.readonly, offline, Zustimmung, PKCE S256, state", () => {
    const u = new URL(
      zustimmungsUrl({ basis: "https://accounts.google.com/o/oauth2/v2/auth", clientId: "cid", redirectUri: "https://app/api/gmail/callback", state: "s1", challenge: "c1" }),
    );
    expect(u.origin + u.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    const q = Object.fromEntries(u.searchParams);
    expect(q).toMatchObject({
      client_id: "cid",
      redirect_uri: "https://app/api/gmail/callback",
      response_type: "code",
      scope: GMAIL_SCOPE,
      access_type: "offline",
      prompt: "consent",
      state: "s1",
      code_challenge: "c1",
      code_challenge_method: "S256",
    });
    expect(q.scope.split(" ")).toEqual(["https://www.googleapis.com/auth/gmail.readonly"]);
  });
});

describe("Cookie und Callback", () => {
  const inhalt = { state: "s-123", verifier: "v-456", nutzerId: "u1", ablauf: 2_000 };

  it("Cookie ist verschlüsselt und nur mit demselben Geheimnis lesbar", () => {
    const c = packeCookie(inhalt, GEHEIM);
    expect(c).not.toContain("v-456");
    expect(entpackeCookie(c, GEHEIM)).toEqual(inhalt);
    expect(entpackeCookie(c, "anderes")).toBeNull();
    expect(entpackeCookie(`${c.slice(0, -2)}xx`, GEHEIM)).toBeNull();
    expect(entpackeCookie(undefined, GEHEIM)).toBeNull();
  });

  it("prüft Cookie, Ablauf, Nutzer und state", () => {
    expect(pruefeCallback(inhalt, "s-123", "u1", 1_000)).toEqual({ ok: true, verifier: "v-456" });
    expect(pruefeCallback(null, "s-123", "u1", 1_000)).toEqual({ ok: false, grund: "cookie" });
    expect(pruefeCallback(inhalt, "s-123", "u1", 3_000)).toEqual({ ok: false, grund: "abgelaufen" });
    expect(pruefeCallback(inhalt, "s-123", "u2", 1_000)).toEqual({ ok: false, grund: "nutzer" });
    expect(pruefeCallback(inhalt, "s-124", "u1", 1_000)).toEqual({ ok: false, grund: "state" });
    expect(pruefeCallback(inhalt, null, "u1", 1_000)).toEqual({ ok: false, grund: "state" });
    expect(pruefeCallback(inhalt, "", "u1", 1_000)).toEqual({ ok: false, grund: "state" });
  });
});

describe("verdeckeTokens", () => {
  it("verdeckt übergebene Tokens, auch angeschnitten, und Google-Formate", () => {
    const rt = "1//0gAbCdEfGhIjKlMnOpQrStUv";
    const t = verdeckeTokens(`Fehler für ${rt} und ${rt.slice(0, 12)} und ya29.a0AfH6SMxyz und Bearer abc.def`, [rt]);
    expect(t).not.toContain("0gAbCdEf");
    expect(t).not.toContain("ya29.a0");
    expect(t).not.toContain("abc.def");
    expect(verdeckeTokens('{"access_token":"geheim1","refresh_token":"geheim2"}', [])).not.toMatch(/geheim/);
    expect(verdeckeTokens("code=4/abc&client_secret=xyz", [])).not.toMatch(/4\/abc|xyz/);
  });
});
