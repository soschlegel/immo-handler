import { afterEach, describe, expect, it, vi } from "vitest";
import manifest from "@/app/manifest";

vi.mock("next-auth", () => ({ default: () => ({ handlers: {}, auth: vi.fn(), signIn: vi.fn(), signOut: vi.fn() }) }));
vi.mock("@/server/db", () => ({ db: {} }));

describe("Eingang für Mieter: gemeinsame Teile", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("bietet GitHub und Google nicht an, auch wenn ihre Variablen gesetzt sind", async () => {
    for (const a of ["GITHUB", "GOOGLE"]) for (const t of ["ID", "SECRET"]) vi.stubEnv(`AUTH_${a}_${t}`, "x");
    const { aktiveAnbieter } = await import("@/server/auth");
    expect(aktiveAnbieter().map((a) => a.id)).toEqual(["github", "google"]);
    vi.stubEnv("EINGANG", "oeffentlich");
    expect(aktiveAnbieter()).toEqual([]);
  });

  it("hat im Manifest kein Teilen-Ziel; die volle App behält es", () => {
    expect(manifest()).toHaveProperty("share_target.action", "/api/teilen");
    vi.stubEnv("EINGANG", "oeffentlich");
    expect(manifest()).not.toHaveProperty("share_target");
  });
});
