import { describe, expect, it } from "vitest";
import { beispieldatenErlaubt } from "./schranke";

describe("beispieldatenErlaubt", () => {
  it("erlaubt nur Datenbanken auf _dev außerhalb von production", () => {
    expect(beispieldatenErlaubt("development", "postgresql://u:p@localhost:5432/immo_dev")).toBe(true);
    expect(beispieldatenErlaubt(undefined, "postgresql://u:p@localhost:5432/immo_paket_dev?schema=public")).toBe(true);
    expect(beispieldatenErlaubt("production", "postgresql://u:p@localhost:5432/immo_dev")).toBe(false);
    expect(beispieldatenErlaubt("development", "postgresql://u:p@localhost:5432/immo_test")).toBe(false);
    expect(beispieldatenErlaubt("development", "postgresql://u:p@localhost:5432/immo_e2e")).toBe(false);
    expect(beispieldatenErlaubt("development", "postgresql://u:p@localhost:5432/immo")).toBe(false);
    expect(beispieldatenErlaubt("development", "postgresql://u:p@localhost:5432/immo_dev_kopie")).toBe(false);
    expect(beispieldatenErlaubt("development", undefined)).toBe(false);
    expect(beispieldatenErlaubt("development", "kein-url")).toBe(false);
  });
});
