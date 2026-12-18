import { describe, expect, it } from "vitest";
import { datenbankName, testAnmeldungErlaubt } from "./test-schalter";

const url = (name: string) => `postgresql://immo:immo@localhost:5433/${name}?schema=public`;

describe("datenbankName", () => {
  it("liest den Namen aus der URL", () => {
    expect(datenbankName(url("immo_dev"))).toBe("immo_dev");
  });

  it("liefert null bei fehlender oder kaputter URL", () => {
    expect(datenbankName(undefined)).toBeNull();
    expect(datenbankName("kein url")).toBeNull();
    expect(datenbankName("postgresql://localhost:5432")).toBeNull();
  });
});

describe("testAnmeldungErlaubt", () => {
  it.each(["immo_dev", "immo_test", "immo_e2e"])("erlaubt außerhalb von production mit %s", (name) => {
    expect(testAnmeldungErlaubt("development", url(name))).toBe(true);
    expect(testAnmeldungErlaubt("test", url(name))).toBe(true);
    expect(testAnmeldungErlaubt(undefined, url(name))).toBe(true);
  });

  it("verbietet in production, auch mit passendem Datenbanknamen", () => {
    expect(testAnmeldungErlaubt("production", url("immo_dev"))).toBe(false);
  });

  it.each(["immo", "immo_prod", "immo_dev_kopie", "dev", "immo-dev", "immo_DEV"])(
    "verbietet mit Datenbank %s",
    (name) => {
      expect(testAnmeldungErlaubt("development", url(name))).toBe(false);
    },
  );

  it("verbietet ohne DATABASE_URL", () => {
    expect(testAnmeldungErlaubt("development", undefined)).toBe(false);
  });
});
