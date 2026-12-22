import { describe, expect, it } from "vitest";
import { einzigesMietverhaeltnisAm, istWarmmiete, selbstGenutztAm, selbstGenutztImJahr } from "./felder";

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

describe("Vorbelegung im Buchungsdialog (Paket „schnell“)", () => {
  const mvs = [
    { id: "alt", von: "2020-01-01", bis: "2024-12-31", kaltmieteCent: 70_000, vorauszahlungCent: 15_000 },
    { id: "neu", von: "2025-01-01", bis: "", kaltmieteCent: 80_000, vorauszahlungCent: 15_050 },
  ];
  it("das einzige am Datum laufende Mietverhältnis; sonst keins", () => {
    expect(einzigesMietverhaeltnisAm(mvs, "2026-12-22")?.id).toBe("neu");
    expect(einzigesMietverhaeltnisAm(mvs, "2024-12-31")?.id).toBe("alt");
    expect(einzigesMietverhaeltnisAm(mvs, "2019-12-31")).toBeNull();
    expect(einzigesMietverhaeltnisAm(mvs, "")).toBeNull();
    expect(einzigesMietverhaeltnisAm([...mvs, { id: "zwei", von: "2026-01-01", bis: "" }], "2026-12-22")).toBeNull();
  });
  it("Warmmiete = Kaltmiete plus Vorauszahlung, nur mit Vorauszahlung", () => {
    expect(istWarmmiete(95_050, mvs[1])).toBe(true);
    expect(istWarmmiete(80_000, mvs[1])).toBe(false);
    expect(istWarmmiete(null, mvs[1])).toBe(false);
    expect(istWarmmiete(80_000, { kaltmieteCent: 80_000, vorauszahlungCent: null })).toBe(false);
    expect(istWarmmiete(95_050, undefined)).toBe(false);
  });
});
