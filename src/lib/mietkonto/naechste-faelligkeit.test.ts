import { describe, expect, it } from "vitest";
import type { KontoGrundlage } from "./forderungen";
import { naechsteFaelligkeit } from "./naechste-faelligkeit";

const D = (s: string) => new Date(`${s}T00:00:00Z`);
const grundlage = (x: Partial<KontoGrundlage> = {}): KontoGrundlage => ({
  beginn: D("2026-10-01"),
  ende: null,
  kontoAb: null,
  anfangssaldoCent: 0,
  stufen: [
    { gueltigAb: D("2026-10-01"), kaltmieteCent: 50_000, nebenkostenVorauszahlungCent: 10_000 },
    { gueltigAb: D("2027-01-01"), kaltmieteCent: 55_000, nebenkostenVorauszahlungCent: 10_000 },
  ],
  anpassungen: [],
  abrechnungen: [],
  ...x,
});

describe("nächste Fälligkeit", () => {
  it("Miete des nächsten Monats mit der dann gültigen Stufe; Rückstände zählen nicht als nächste", () => {
    expect(naechsteFaelligkeit({ grundlage: grundlage(), zahlungen: [] }, D("2026-12-20"))).toMatchObject({ am: D("2027-01-06"), offenCent: 65_000 });
  });

  it("im Voraus Gezahltes zählt: dann ist der Monat danach die nächste", () => {
    const zahlungen = [{ datum: D("2026-12-15"), betragCent: 3 * 60_000 + 65_000 }];
    expect(naechsteFaelligkeit({ grundlage: grundlage(), zahlungen }, D("2026-12-20"))).toMatchObject({ am: D("2027-02-03"), offenCent: 65_000 });
  });

  it("heute fällig zählt noch", () => {
    expect(naechsteFaelligkeit({ grundlage: grundlage(), zahlungen: [] }, D("2026-12-03"))).toMatchObject({ am: D("2026-12-03"), offenCent: 60_000 });
  });

  it("Mietende: danach keine Fälligkeit; endet die Miete mitten im nächsten Monat, zählt der Anteil", () => {
    expect(naechsteFaelligkeit({ grundlage: grundlage({ ende: D("2026-12-31") }), zahlungen: [] }, D("2026-12-20"))).toBeNull();
    const anteilig = naechsteFaelligkeit({ grundlage: grundlage({ ende: D("2027-01-15") }), zahlungen: [] }, D("2026-12-20"));
    expect(anteilig!.offenCent).toBeLessThan(65_000);
  });
});
