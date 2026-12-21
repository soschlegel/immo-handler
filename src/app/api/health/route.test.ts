import { beforeEach, describe, expect, it, vi } from "vitest";

const stand = vi.hoisted(() => ({ erreichbar: true }));
vi.mock("@/server/gesundheit", () => ({ datenbankErreichbar: async () => stand.erreichbar }));

import { GET } from "./route";

describe("GET /api/health", () => {
  beforeEach(() => {
    stand.erreichbar = true;
  });

  it("antwortet 200 mit nur dem Status, ohne Version und Einzelheiten", async () => {
    const antwort = await GET();
    expect(antwort.status).toBe(200);
    expect(await antwort.json()).toEqual({ status: "ok" });
    expect(antwort.headers.get("Cache-Control")).toBe("no-store");
  });

  it("antwortet 503 mit nur dem Status, wenn die Datenbank nicht antwortet", async () => {
    stand.erreichbar = false;
    const antwort = await GET();
    expect(antwort.status).toBe(503);
    expect(await antwort.json()).toEqual({ status: "fehler" });
  });
});
