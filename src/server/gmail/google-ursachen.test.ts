// Ursachen von Ablehnungen durch Google (ohne Datenbank, nachgestellte Antworten): Code-Tausch, Profil und Abruf.
// Die Ursache ist maschinenlesbar; Klassen und Meldungen bleiben, wie der Worker sie kennt.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { erneuereToken, leseProfil, sucheNachrichten, tauscheCode } from "./google";
import {
  begrenzungAus,
  GoogleAbgelehntFehler,
  GoogleNichtErreichbarFehler,
  GoogleTokenUngueltigFehler,
  googleFehlertext,
  leseRetryAfter,
  ursacheAus,
  wirfFuerStatus,
} from "./http";
import { drossele, imTakt, pauseVor, setzeTaktZurueck, takt } from "./takt";
import { GMAIL_SCOPE } from "./oauth";
import type { GoogleZiele } from "./ziele";

const ZIELE: GoogleZiele = { zustimmung: "http://g.test/auth", token: "http://g.test/token", widerruf: "http://g.test/revoke", gmail: "http://g.test" };
const CLIENT = { clientId: "id", clientSecret: "secret-geheim" };
const P = { code: "code-geheim", verifier: "v".repeat(43), redirectUri: "http://app.test/api/gmail/callback" };

function antwortet(status: number, daten: unknown) {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(daten), { status, headers: { "content-type": "application/json" } })));
}

async function fehler(p: Promise<unknown>): Promise<unknown> {
  return p.then(
    () => null,
    (e: unknown) => e,
  );
}

const API_AUS = {
  error: {
    code: 403,
    message: "Gmail API has not been used in project 123 before or it is disabled.",
    errors: [{ reason: "accessNotConfigured", domain: "usageLimits" }],
    status: "PERMISSION_DENIED",
    details: [{ "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason: "SERVICE_DISABLED" }],
  },
};

let uhr = 0;
const pausen: { ms: number; art: string }[] = [];
beforeEach(() => {
  uhr = 1_000_000;
  pausen.length = 0;
  setzeTaktZurueck({
    jetzt: () => uhr,
    warte: async (ms, art) => {
      uhr += ms;
      pausen.push({ ms, art });
    },
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  setzeTaktZurueck();
});

describe("Google: Ursache beim Code-Tausch", () => {
  it("ohne gmail.readonly im Scope → scope-fehlt (auch wenn das Refresh-Token fehlt)", async () => {
    antwortet(200, { access_token: "ya29.x", scope: "openid email" });
    const f = await fehler(tauscheCode(P, CLIENT, ZIELE));
    expect(f).toBeInstanceOf(GoogleAbgelehntFehler);
    expect((f as GoogleAbgelehntFehler).ursache).toBe("scope-fehlt");
  });

  it("ohne Refresh-Token → kein-refresh-token", async () => {
    antwortet(200, { access_token: "ya29.x", scope: GMAIL_SCOPE });
    expect(((await fehler(tauscheCode(P, CLIENT, ZIELE))) as GoogleAbgelehntFehler).ursache).toBe("kein-refresh-token");
  });

  it.each([
    [401, "invalid_client", "client-abgelehnt"],
    [400, "unauthorized_client", "client-abgelehnt"],
    [400, "redirect_uri_mismatch", "weiterleitung-falsch"],
  ] as const)("%i %s → %s, Meldung ohne Geheimnisse", async (status, code, ursache) => {
    antwortet(status, { error: code, error_description: `kaputt ${CLIENT.clientSecret} ${P.code}` });
    const f = await fehler(tauscheCode(P, CLIENT, ZIELE));
    expect(f).toBeInstanceOf(GoogleAbgelehntFehler);
    expect((f as GoogleAbgelehntFehler).ursache).toBe(ursache);
    expect((f as Error).message).not.toMatch(/geheim/);
  });

  it("invalid_grant → GoogleTokenUngueltigFehler mit grant-ungueltig", async () => {
    antwortet(400, { error: "invalid_grant", error_description: "Bad Request" });
    const f = await fehler(tauscheCode(P, CLIENT, ZIELE));
    expect(f).toBeInstanceOf(GoogleTokenUngueltigFehler);
    expect((f as GoogleTokenUngueltigFehler).ursache).toBe("grant-ungueltig");
  });

  it("andere Ablehnung → ohne Ursache", async () => {
    antwortet(400, { error: "invalid_request" });
    const f = await fehler(tauscheCode(P, CLIENT, ZIELE));
    expect(f).toBeInstanceOf(GoogleAbgelehntFehler);
    expect((f as GoogleAbgelehntFehler).ursache).toBeUndefined();
  });
});

describe("Google: Ursache bei der Gmail-API", () => {
  it("Profil 403 accessNotConfigured/SERVICE_DISABLED → api-aus", async () => {
    antwortet(403, API_AUS);
    const f = await fehler(leseProfil("ya29.zugriff", ZIELE));
    expect(f).toBeInstanceOf(GoogleAbgelehntFehler);
    expect((f as GoogleAbgelehntFehler).ursache).toBe("api-aus");
    expect((f as GoogleAbgelehntFehler).status).toBe(403);
  });

  it("403 mit unzureichendem Scope → scope-fehlt; anderer 403 → ohne Ursache", async () => {
    antwortet(403, { error: { code: 403, status: "PERMISSION_DENIED", details: [{ reason: "ACCESS_TOKEN_SCOPE_INSUFFICIENT" }] } });
    expect(((await fehler(sucheNachrichten("ya29.z", "from:x", null, ZIELE))) as GoogleAbgelehntFehler).ursache).toBe("scope-fehlt");
    antwortet(403, { error: { code: 403, status: "PERMISSION_DENIED", errors: [{ reason: "forbidden" }] } });
    const f = await fehler(leseProfil("ya29.z", ZIELE));
    expect(f).toBeInstanceOf(GoogleAbgelehntFehler);
    expect((f as GoogleAbgelehntFehler).ursache).toBeUndefined();
  });
});

describe("Google: Worker-Verhalten unverändert", () => {
  it("Token erneuern: invalid_grant bleibt GoogleTokenUngueltigFehler (neu verbinden nötig), Text wie bisher", async () => {
    antwortet(400, { error: "invalid_grant", error_description: "Token has been expired or revoked." });
    const f = await fehler(erneuereToken("1//refresh-geheim", CLIENT, ZIELE));
    expect(f).toBeInstanceOf(GoogleTokenUngueltigFehler);
    expect((f as Error).message).toBe("Token erneuern: Zugriff widerrufen oder abgelaufen (invalid_grant: Token has been expired or revoked.).");
  });

  it("Gmail 401 bleibt GoogleTokenUngueltigFehler ohne Ursache", async () => {
    antwortet(401, { error: { code: 401, status: "UNAUTHENTICATED", message: "Invalid Credentials" } });
    const f = await fehler(leseProfil("ya29.z", ZIELE));
    expect(f).toBeInstanceOf(GoogleTokenUngueltigFehler);
    expect((f as GoogleTokenUngueltigFehler).ursache).toBeUndefined();
  });
});

describe("Google: Gründe und Ursache (rein)", () => {
  it("liest reason aus errors[] und details[], nur Kennungen", () => {
    expect(googleFehlertext(JSON.stringify(API_AUS), []).gruende).toEqual(["accessNotConfigured", "SERVICE_DISABLED"]);
    expect(googleFehlertext(JSON.stringify({ error: { errors: [{ reason: "a b<script>" }, { reason: 5 }] } }), []).gruende).toEqual([]);
    expect(googleFehlertext("kein json", []).gruende).toEqual([]);
  });

  it("ursacheAus: Token-Endpunkt nach Code, API nur bei 403", () => {
    expect(ursacheAus(400, "invalid_grant", [], true)).toBe("grant-ungueltig");
    expect(ursacheAus(400, "constructor", [], true)).toBeUndefined();
    expect(ursacheAus(400, null, ["accessNotConfigured"], false)).toBeUndefined();
    expect(ursacheAus(403, null, ["SERVICE_DISABLED"], false)).toBe("api-aus");
  });

  it("wirfFuerStatus: 5xx bleibt „nicht erreichbar“ ohne Ursache", () => {
    expect(() => wirfFuerStatus({ status: 503, text: "{}" }, "Gmail", [])).toThrow(/antwortet mit 503/);
  });
});

describe("Gmail: Ratenbegrenzung und Takt", () => {
  const BEGRENZT = { error: { code: 403, status: "PERMISSION_DENIED", errors: [{ reason: "rateLimitExceeded" }], message: "Quota exceeded" } };

  it("erkennt Ratenbegrenzung je Minute und Tagesgrenze", () => {
    expect(begrenzungAus(429, null, [])).toBe("minute");
    expect(begrenzungAus(403, null, ["userRateLimitExceeded"])).toBe("minute");
    expect(begrenzungAus(403, "RESOURCE_EXHAUSTED", [])).toBe("minute");
    expect(begrenzungAus(403, null, ["dailyLimitExceeded"])).toBe("tag");
    expect(begrenzungAus(429, null, ["quotaExceeded"])).toBe("tag");
    expect(begrenzungAus(403, null, ["forbidden"])).toBeNull();
    expect(begrenzungAus(500, null, ["rateLimitExceeded"])).toBeNull();
  });

  it("wirfFuerStatus: Minute → vorübergehend mit Retry-After, Tag → endgültig", () => {
    const f = (() => {
      try {
        wirfFuerStatus({ status: 403, text: JSON.stringify(BEGRENZT), wartenMs: 7000 }, "Gmail", []);
      } catch (e) {
        return e;
      }
    })();
    expect(f).toBeInstanceOf(GoogleNichtErreichbarFehler);
    expect(f).toMatchObject({ ursache: "ratenbegrenzung", wartenMs: 7000 });
    const tag = { error: { code: 403, errors: [{ reason: "dailyLimitExceeded" }] } };
    expect(() => wirfFuerStatus({ status: 403, text: JSON.stringify(tag) }, "Gmail", [])).toThrow(GoogleAbgelehntFehler);
  });

  it("Retry-After: Sekunden oder Datum, begrenzt", () => {
    expect(leseRetryAfter("5")).toBe(5000);
    expect(leseRetryAfter(new Date(10_000).toUTCString(), 4_000)).toBe(6000);
    expect(leseRetryAfter("bald")).toBeNull();
    expect(leseRetryAfter("999999")).toBe(3_600_000);
  });

  it("Takt: Abstand je Quota-Einheit (3.000 Einheiten je Minute)", async () => {
    await drossele(60);
    await drossele(60);
    await drossele(5);
    expect(pausen).toEqual([
      { ms: 1200, art: "takt" },
      { ms: 1200, art: "takt" },
    ]);
    expect(60_000 / takt.einheitMs).toBe(3000);
  });

  it("imTakt: wiederholt nur bei Ratenbegrenzung, höchstens takt.versuche, wachsende Pause", async () => {
    let n = 0;
    const r = await imTakt(1, async () => {
      if (++n < 3) throw new GoogleNichtErreichbarFehler("x", "ratenbegrenzung");
      return "ok";
    });
    expect([r, n]).toEqual(["ok", 3]);
    expect(pausen.filter((p) => p.art === "pause").map((p) => p.ms)).toEqual([2000, 4000]);
    n = 0;
    await expect(imTakt(1, async () => (n++, Promise.reject(new GoogleNichtErreichbarFehler("x", "ratenbegrenzung"))))).rejects.toThrow();
    expect(n).toBe(takt.versuche);
    n = 0;
    await expect(imTakt(1, async () => (n++, Promise.reject(new GoogleNichtErreichbarFehler("netz"))))).rejects.toThrow();
    expect(n).toBe(1);
    expect(pauseVor(10)).toBe(takt.maxWarteMs);
  });

  it("Gmail-Aufruf: 403 rateLimitExceeded, dann Erfolg", async () => {
    let n = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        ++n === 1
          ? new Response(JSON.stringify(BEGRENZT), { status: 403, headers: { "retry-after": "3" } })
          : new Response(JSON.stringify({ emailAddress: "ich@gmail.test" }), { status: 200 }),
      ),
    );
    expect(await leseProfil("ya29.z", ZIELE)).toBe("ich@gmail.test");
    expect(pausen.filter((p) => p.art === "pause").map((p) => p.ms)).toEqual([3000]);
  });
});