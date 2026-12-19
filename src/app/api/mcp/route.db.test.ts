// Herkunftsprüfung der MCP-Route (Paket „Abschluss“) gegen DATABASE_URL_TEST: Vergleich mit dem eigenen Ursprung aus
// AUTH_URL statt mit dem Host der Anfrage. Hinter einem Reverse Proxy (Anfrage an app:3000, Browser auf der
// öffentlichen Adresse) kommt der eigene Ursprung durch; fremde Herkunft, `null` und Unlesbares bleiben 403, ohne
// Origin (Programme) entscheidet allein der Key.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { hatTestDatenbank } from "@/server/dienste/test-hilfe";
import { fremdeHerkunft } from "@/server/herkunft";
import { mitNutzern, neuerKey } from "@/server/schnittstellen/test-hilfe";
import * as route from "./route";

const OEFFENTLICH = "https://immo.example.de";
const INTERN = "http://app:3000/api/mcp";
const BODY = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} });

function anfrage(origin: string | null, key?: string) {
  const headers: Record<string, string> = { "content-type": "application/json", accept: "application/json, text/event-stream" };
  if (origin !== null) headers.origin = origin;
  if (key) headers.authorization = `Bearer ${key}`;
  return new Request(INTERN, { method: "POST", headers, body: BODY });
}

describe("fremdeHerkunft", () => {
  let vorher: string | undefined;
  beforeAll(() => {
    vorher = process.env.AUTH_URL;
    process.env.AUTH_URL = `${OEFFENTLICH}/`;
  });
  afterAll(() => {
    if (vorher === undefined) delete process.env.AUTH_URL;
    else process.env.AUTH_URL = vorher;
  });

  it("eigener Ursprung (AUTH_URL) ist nicht fremd, auch wenn die Anfrage an einen anderen Host geht", () => {
    expect(fremdeHerkunft(anfrage(OEFFENTLICH))).toBe(false);
    expect(fremdeHerkunft(anfrage(null))).toBe(false);
  });

  it("fremd: andere Seite, anderer Port oder Schema, der interne Host, null, Unlesbares", () => {
    for (const o of ["https://boese.example", "https://immo.example.de:8443", "http://immo.example.de", "http://app:3000", "null", "::"]) {
      expect(fremdeHerkunft(anfrage(o)), o).toBe(true);
    }
  });
});

describe.skipIf(!hatTestDatenbank)("MCP-Route: Herkunft (Datenbank)", () => {
  const n = mitNutzern();
  let vorher: string | undefined;
  beforeAll(() => {
    vorher = process.env.AUTH_URL;
    process.env.AUTH_URL = OEFFENTLICH;
  });
  afterAll(() => {
    if (vorher === undefined) delete process.env.AUTH_URL;
    else process.env.AUTH_URL = vorher;
  });

  it("fremde Herkunft, null und der interne Host: 403 trotz gültigem Key", async () => {
    const { key } = await neuerKey(n.admin, "READ");
    for (const o of ["https://boese.example", "null", "http://app:3000"]) {
      expect((await route.POST(anfrage(o, key))).status, o).toBe(403);
    }
  });

  it("eigener Ursprung hinter dem Proxy und ohne Origin: weiter zur Key-Prüfung", async () => {
    const { key } = await neuerKey(n.admin, "READ");
    for (const o of [OEFFENTLICH, null]) {
      const antwort = await route.POST(anfrage(o, key));
      expect(antwort.status, String(o)).not.toBe(403);
      expect(antwort.status, String(o)).toBeLessThan(400);
    }
    // Ohne Key bleibt es bei 401, auch vom eigenen Ursprung.
    expect((await route.POST(anfrage(OEFFENTLICH))).status).toBe(401);
  });
});
