import { describe, expect, it } from "vitest";
import { selbstGenutztAm, selbstGenutztImJahr } from "./felder";

const ZEIT = [{ von: "2025-07-01", bis: "2026-03-31" }];
const OFFEN = [{ von: "2021-08-01", bis: "" }];

describe("selbstGenutztAm", () => {
  it("Datum im Zeitraum (Beginn und Ende zählen mit)", () => {
    expect(selbstGenutztAm(ZEIT, "2025-07-01")).toBe(true);
    expect(selbstGenutztAm(ZEIT, "2026-03-31")).toBe(true);
    expect(selbstGenutztAm(OFFEN, "2030-01-01")).toBe(true);
  });

  it("außerhalb, ohne Zeiträume oder ohne gültiges Datum: nein", () => {
    expect(selbstGenutztAm(ZEIT, "2025-06-30")).toBe(false);
    expect(selbstGenutztAm(ZEIT, "2026-04-01")).toBe(false);
    expect(selbstGenutztAm(undefined, "2025-08-01")).toBe(false);
    expect(selbstGenutztAm(ZEIT, "")).toBe(false);
  });

  it("im selben Jahr vor der Selbstnutzung: § 35a wird angeboten, steuerrelevant bleibt Vorgabe der Kategorie", () => {
    expect(selbstGenutztImJahr(ZEIT, "2025-03-01")).toBe(true);
    expect(selbstGenutztAm(ZEIT, "2025-03-01")).toBe(false);
  });
});
