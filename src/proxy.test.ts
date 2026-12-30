// Der Proxy mit und ohne Mieter-Adresse (Paket „mieteradresse“). Die Regeln selbst: lib/mieter-image.test.ts, lib/kopfzeilen.test.ts.

import { NextRequest } from "next/server.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { proxy } from "./proxy";

vi.mock("next/server", () => import("next/server.js"));

const TOKEN = "b".repeat(43);
const rufe = (pfad: string, init: { method?: string; headers?: Record<string, string> } = {}) => proxy(new NextRequest(`https://verwaltung.example.org${pfad}`, init));

const FORMULAR = { "content-type": "application/x-www-form-urlencoded" };

describe("Proxy: Formular, das der Browser vor React abschickt", () => {
  beforeEach(() => {
    vi.stubEnv("MIETER_IMAGE", "nein");
    vi.stubEnv("MIETER_URL", "");
    vi.stubEnv("AUTH_URL", "https://verwaltung.example.org");
  });
  afterEach(() => void vi.unstubAllEnvs());

  it("führt mit 303 auf dieselbe Seite zurück, auch ohne Sitzung und mit den Kopfzeilen der Seite", () => {
    for (const p of ["/anmelden", "/wohnobjekte/neu?ort=x", `/angaben/${TOKEN}`]) {
      const a = rufe(p, { method: "POST", headers: FORMULAR });
      expect([a.status, a.headers.get("location")], p).toEqual([303, `https://verwaltung.example.org${p}`]);
      expect(a.headers.get("x-frame-options")).toBe("DENY");
    }
    expect(rufe(`/angaben/${TOKEN}`, { method: "POST", headers: FORMULAR }).headers.get("referrer-policy")).toBe("no-referrer");
  });

  it("lässt Server Actions, Schnittstellen und Abrufe unberührt", () => {
    const weiter = (p: string, method: string, headers: Record<string, string>) => expect(rufe(p, { method, headers }).headers.get("x-middleware-next"), p).toBe("1");
    weiter("/anmelden", "POST", { "content-type": "multipart/form-data; boundary=x" });
    weiter("/anmelden", "POST", { ...FORMULAR, "next-action": "a" });
    weiter("/api/gmail/verbinden", "POST", FORMULAR);
    weiter("/anmelden", "GET", {});
  });
});

describe("Proxy: Wege der Mieter und Interessenten in der Verwaltung", () => {
  beforeEach(() => {
    vi.stubEnv("MIETER_IMAGE", "nein");
    vi.stubEnv("AUTH_URL", "https://verwaltung.example.org");
  });
  afterEach(() => void vi.unstubAllEnvs());

  it("ohne Mieter-Adresse wie bisher", () => {
    vi.stubEnv("MIETER_URL", "");
    expect(rufe("/mein").headers.get("location")).toBe("https://verwaltung.example.org/anmelden");
    for (const p of [`/angaben/${TOKEN}`, `/einladung/${TOKEN}`, "/api/mein/dokumente/x/datei"]) {
      const a = rufe(p);
      expect([a.status, a.headers.get("x-middleware-next"), a.headers.get("x-middleware-rewrite")], p).toEqual([200, "1", null]);
    }
  });

  it("mit Mieter-Adresse: Seiten zeigen den Hinweis, ohne Spur des Tokens in Kopfzeilen für andere; Dateien und Schreibendes 404", async () => {
    vi.stubEnv("MIETER_URL", "https://mieter.example.org");
    for (const p of ["/mein", "/mein/x", `/angaben/${TOKEN}?a=1`, `/einladung/${TOKEN}`, `/ansicht/${TOKEN}`]) {
      const a = rufe(p);
      expect(a.headers.get("x-middleware-rewrite"), p).toBe("https://verwaltung.example.org/mieter-adresse");
      expect(a.headers.get("x-middleware-request-x-mieterweg")).toBe(p.split("?")[0]);
      expect(a.headers.get("location")).toBeNull();
      expect([a.headers.get("referrer-policy"), a.headers.get("cache-control")]).toEqual(["no-referrer", "private, no-store"]);
      expect(a.headers.get("content-security-policy")).toContain("default-src 'self'");
    }
    for (const [p, method] of [["/api/mein/dokumente/x/datei", "GET"], [`/angaben/${TOKEN}`, "POST"], ["/mein/x/schaeden/neu", "POST"]]) {
      const a = rufe(p, { method });
      expect(a.status, p).toBe(404);
      expect(await a.json()).toEqual({ fehler: "Nicht gefunden." });
    }
    for (const p of ["/anmelden", "/api/health", "/datenschutz"]) expect(rufe(p).headers.get("x-middleware-next"), p).toBe("1");
  });

  it("übernimmt den Weg nie aus einer mitgeschickten Kopfzeile", () => {
    vi.stubEnv("MIETER_URL", "https://mieter.example.org");
    const a = rufe("/anmelden", { headers: { "x-mieterweg": "/mein/boese" } });
    expect(a.headers.get("x-middleware-request-x-mieterweg")).toBeNull();
    expect(a.headers.get("x-middleware-override-headers")).not.toContain("x-mieterweg");
  });
});
