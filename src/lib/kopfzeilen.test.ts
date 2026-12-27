import { describe, expect, it } from "vitest";
import {
  brauchtAnmeldung,
  dateiRichtlinie,
  erzeugeNonce,
  istHttps,
  istSeite, kopfzeilenOeffentlicherLink,
  PERMISSIONS_POLICY,
  seitenRichtlinie,
  sicherheitsKopfzeilen,
} from "./kopfzeilen";

/** Zerlegt eine Richtlinie in Direktive → Werte. */
function zerlege(richtlinie: string): Record<string, string[]> {
  return Object.fromEntries(
    richtlinie.split(";").map((teil) => {
      const [name, ...werte] = teil.trim().split(/\s+/);
      return [name, werte];
    }),
  );
}

const NONCE = "AAAAAAAAAAAAAAAAAAAAAA==";

describe("seitenRichtlinie", () => {
  it("erlaubt Skripte nur mit Nonce (kein unsafe-inline, kein eval in Produktion)", () => {
    const r = zerlege(seitenRichtlinie({ nonce: NONCE }));
    expect(r["script-src"]).toEqual(["'self'", `'nonce-${NONCE}'`, "'strict-dynamic'"]);
    expect(r["script-src"]).not.toContain("'unsafe-inline'");
    expect(r["script-src"]).not.toContain("'unsafe-eval'");
  });

  it("verbietet Einbetten, Plugins und fremde Basis-Adressen", () => {
    const r = zerlege(seitenRichtlinie({ nonce: NONCE }));
    expect(r["frame-ancestors"]).toEqual(["'none'"]);
    expect(r["object-src"]).toEqual(["'none'"]);
    // Eingebettet wird nur Eigenes (PDF in der Dateiansicht), nie blob:, data: oder Fremdes.
    expect(r["frame-src"]).toEqual(["'self'"]);
    expect(r["base-uri"]).toEqual(["'none'"]);
    expect(r["default-src"]).toEqual(["'self'"]);
  });

  it("lässt nur die nötigen Ausnahmen zu", () => {
    const r = zerlege(seitenRichtlinie({ nonce: NONCE }));
    // Unterschrift (Canvas → data:) und Foto-Vorschau (blob:).
    expect(r["img-src"]).toEqual(["'self'", "data:", "blob:"]);
    expect(r["style-src"]).toEqual(["'self'", "'unsafe-inline'"]);
    expect(r["connect-src"]).toEqual(["'self'"]);
    // Service Worker und Manifest der installierbaren App.
    expect(r["worker-src"]).toEqual(["'self'"]);
    expect(r["manifest-src"]).toEqual(["'self'"]);
    expect(r["form-action"]).toEqual(["'self'", "https://github.com", "https://accounts.google.com"]);
  });

  it("Entwicklungsserver: eval und WebSocket für HMR, kein upgrade-insecure-requests", () => {
    const r = zerlege(seitenRichtlinie({ nonce: NONCE, dev: true, https: true }));
    expect(r["script-src"]).toContain("'unsafe-eval'");
    expect(r["connect-src"]).toEqual(["'self'", "ws:", "wss:"]);
    expect(r["upgrade-insecure-requests"]).toBeUndefined();
  });

  it("upgrade-insecure-requests nur bei https", () => {
    expect(seitenRichtlinie({ nonce: NONCE, https: true })).toMatch(/; upgrade-insecure-requests$/);
    expect(seitenRichtlinie({ nonce: NONCE, https: false })).not.toContain("upgrade-insecure-requests");
  });

  it("nimmt nur eine saubere Nonce (keine Einschleusung)", () => {
    expect(() => seitenRichtlinie({ nonce: "abc'; script-src *" })).toThrow();
    expect(() => seitenRichtlinie({ nonce: "" })).toThrow();
  });
});

describe("erzeugeNonce", () => {
  it("128 Bit base64, jedes Mal neu, passt zur Richtlinie", () => {
    const a = erzeugeNonce();
    expect(a).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(erzeugeNonce()).not.toBe(a);
    expect(() => seitenRichtlinie({ nonce: a })).not.toThrow();
  });
});

describe("sicherheitsKopfzeilen", () => {
  it("setzt die festen Kopfzeilen", () => {
    const k = sicherheitsKopfzeilen({ https: false });
    expect(k["X-Content-Type-Options"]).toBe("nosniff");
    expect(k["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(k["X-Frame-Options"]).toBe("DENY");
    expect(k["Permissions-Policy"]).toBe(PERMISSIONS_POLICY);
  });

  it("HSTS nur, wenn AUTH_URL https ist", () => {
    expect(sicherheitsKopfzeilen({ https: false })["Strict-Transport-Security"]).toBeUndefined();
    expect(sicherheitsKopfzeilen({ https: true })["Strict-Transport-Security"]).toBe("max-age=31536000");
    expect(istHttps("https://immo.example.de")).toBe(true);
    expect(istHttps(" HTTPS://immo.example.de ")).toBe(true);
    expect(istHttps("http://localhost:3000")).toBe(false);
    expect(istHttps(undefined)).toBe(false);
  });

  it("Kamera nur für den eigenen Ursprung (Übergabeprotokoll), Mikrofon und Standort aus", () => {
    const regeln = Object.fromEntries(PERMISSIONS_POLICY.split(", ").map((r) => r.split("=")));
    expect(regeln.camera).toBe("(self)");
    expect(regeln.microphone).toBe("()");
    expect(regeln.geolocation).toBe("()");
  });
});

describe("Regeln des Proxys", () => {
  it("Anmeldung nötig wie bisher (Matcher bis 0.2.18)", () => {
    for (const p of ["/", "/wohnobjekte", "/mietverhaeltnisse/abc", "/mein", "/uebergaben/x/aufnehmen"]) expect(brauchtAnmeldung(p), p).toBe(true);
    for (const p of ["/anmelden", "/einladung/tok", "/api/health", "/_next/data/x", "/favicon.ico", "/sw.js", "/manifest.webmanifest", "/icon.svg"]) {
      expect(brauchtAnmeldung(p), p).toBe(false);
    }
  });

  it("Rechtsseiten ohne Anmeldung, aber nur genau diese Pfade; sie bekommen die Seiten-Richtlinie", () => {
    for (const p of ["/datenschutz", "/nutzungsbedingungen", "/impressum", "/impressum/"]) {
      expect(brauchtAnmeldung(p), p).toBe(false);
      expect(istSeite(p), p).toBe(true);
    }
    for (const p of ["/datenschutz/x", "/impressumx", "/einstellungen/impressum", "/mein/datenschutz"]) expect(brauchtAnmeldung(p), p).toBe(true);
  });

  it("Formulare für Interessenten (Paket „interessenten“): ohne Anmeldung, unveränderte Seiten-Richtlinie, kein Referrer, kein Speichern, kein Index", () => {
    expect(brauchtAnmeldung("/angaben/tok")).toBe(false);
    expect(istSeite("/angaben/tok")).toBe(true);
    for (const p of ["/angaben", "/angabenx/tok", "/interessenten", "/interessenten/neu"]) expect(brauchtAnmeldung(p), p).toBe(true);
    expect(kopfzeilenOeffentlicherLink("/angaben/tok")).toEqual({ "Referrer-Policy": "no-referrer", "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow, noarchive" });
    for (const p of ["/", "/angabenx", "/einladung/tok", "/interessenten/angaben"]) expect(kopfzeilenOeffentlicherLink(p), p).toEqual({});
  });

  it("Seiten-Richtlinie für alles außer API und Next-Interna", () => {
    for (const p of ["/", "/anmelden", "/einladung/tok", "/sw.js", "/manifest.webmanifest"]) expect(istSeite(p), p).toBe(true);
    for (const p of ["/api/dokumente/x/datei", "/api/auth/callback/github", "/_next/data/x.json"]) expect(istSeite(p), p).toBe(false);
  });

  it("robots.txt und die Upload-Adresse ohne Anmeldung; die Upload-Adresse ohne Seiten-Richtlinie (Paket „MCP-Upload“)", () => {
    expect(brauchtAnmeldung("/robots.txt")).toBe(false);
    expect(brauchtAnmeldung("/api/mcp/upload/abc")).toBe(false);
    expect(istSeite("/api/mcp/upload/abc")).toBe(false);
  });
});

describe("dateiRichtlinie", () => {
  it("Bilder und andere Dateien in einer Sandbox ohne Skripte", () => {
    for (const typ of ["image/png", "image/jpeg", "image/svg+xml", "text/html", "application/octet-stream"]) {
      const r = zerlege(dateiRichtlinie(typ));
      expect(r.sandbox, typ).toEqual([]);
      expect(r["default-src"], typ).toEqual(["'none'"]);
      expect(r["script-src"], typ).toBeUndefined();
      expect(r["frame-ancestors"], typ).toEqual(["'none'"]);
    }
  });

  it("PDF: nur von der App selbst einbettbar (Dateiansicht), ohne Sandbox (Betrachter des Browsers)", () => {
    expect(dateiRichtlinie("application/pdf")).toBe("frame-ancestors 'self'");
    expect(dateiRichtlinie("Application/PDF")).toBe("frame-ancestors 'self'");
  });
});
