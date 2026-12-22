import { describe, expect, it } from "vitest";
import { leseEingaben } from "./eingaben";
import { rechneSzenario } from "./szenario";
import { beispiel, RAHMEN, STICHTAG } from "./testhilfe";

// 80 m², geplante Miete 1.000 € = 12,50 €/m². Vergleichsmiete 9,00–12,00 €/m², Mittel 10,50 €/m² → 840 € im Monat,
// zulässig mit Mietpreisbremse 924 €.
const SPANNE = { vonCent: 900, bisCent: 1200, mittelCent: 1050 };
const MIT_BREMSE = { ...RAHMEN, vergleichsmiete: SPANNE, mietpreisbremse: true };

describe("Kaufrechner: Miete im Vergleich", () => {
  it("ohne Vergleichsmiete keine Gruppe; bei Eigennutzung auch nicht", () => {
    expect(rechneSzenario(beispiel(), "VERMIETUNG", RAHMEN, STICHTAG).mieteVergleich).toBeNull();
    expect(rechneSzenario(beispiel(), "EIGENNUTZUNG", MIT_BREMSE, STICHTAG).mieteVergleich).toBeNull();
  });

  it("Bremse ohne Vergleichsmiete: Hinweis", () => {
    const erg = rechneSzenario(beispiel(), "VERMIETUNG", { ...RAHMEN, mietpreisbremse: true }, STICHTAG);
    expect(erg.hinweise.join(" ")).toContain("keine Vergleichsmiete");
  });

  it("Mietpreisbremse: 1.000 € liegt 76,00 € über 924,00 €; Einordnung über der Spanne; Warnung", () => {
    const erg = rechneSzenario(beispiel(), "VERMIETUNG", MIT_BREMSE, STICHTAG);
    const m = erg.mieteVergleich!;
    expect(m).toMatchObject({ geplantQmCent: 1250, einordnung: "ueber", vergleichMonatCent: 84_000, basisArt: "mittelwert", ueberZulaessigCent: 7_600 });
    expect(m.bremse).toEqual({ gilt: true, grenzeCent: 92_400, zulaessigCent: 92_400, vormieteMassgeblich: false });
    expect(erg.hinweise.join(" ")).toContain("76,00\u00a0€ über der nach der Mietpreisbremse zulässigen Miete");
    // nötige Miete im Vergleich zur zulässigen
    const noetig = erg.umkehr!.noetigeMieteNachSteuern;
    expect(noetig.status).toBe("ok");
    if (noetig.status === "ok") expect(m.noetigNachSteuern).toEqual({ noetigCent: noetig.wertCent, abstandCent: noetig.wertCent - 92_400 });
    expect(erg.annahmen.miete).toContain("Oberwert");
  });

  it("Ausnahme Erstbezug: keine Grenze; höhere Vormiete gilt", () => {
    const neubau = leseEingaben({ ...beispiel(), miete: { erstbezugNach2014: true } });
    expect(rechneSzenario(neubau, "VERMIETUNG", MIT_BREMSE, STICHTAG).mieteVergleich!.bremse).toEqual({ gilt: false, grund: "erstbezug" });
    const vormiete = leseEingaben({ ...beispiel(), miete: { vormieteMonatCent: 105_000 } });
    const m = rechneSzenario(vormiete, "VERMIETUNG", MIT_BREMSE, STICHTAG).mieteVergleich!;
    expect(m.bremse).toMatchObject({ zulaessigCent: 105_000, vormieteMassgeblich: true });
    expect(m.ueberZulaessigCent).toBeNull();
  });

  it("ohne Mittelwert mit dem Oberwert (12,00 € × 80 m² = 960 €, zulässig 1.056 €)", () => {
    const m = rechneSzenario(beispiel(), "VERMIETUNG", { ...MIT_BREMSE, vergleichsmiete: { ...SPANNE, mittelCent: null } }, STICHTAG).mieteVergleich!;
    expect(m).toMatchObject({ basisArt: "oberwert", vergleichMonatCent: 96_000, ueberZulaessigCent: null });
  });

  it("vermietet gekauft: keine Bremse, Kappung 20 % von 700 € → 840 € (Vergleichsmiete)", () => {
    const e = leseEingaben({ ...beispiel(), miete: { vermietetBeiKauf: true, aktuelleKaltmieteMonatCent: 70_000 } });
    const m = rechneSzenario(e, "VERMIETUNG", MIT_BREMSE, STICHTAG).mieteVergleich!;
    expect(m.bremse).toBeNull();
    expect(m.kappung).toMatchObject({ grenzeBp: 2000, runden: [84_000], hoechstCent: 84_000 });
    expect(m.erreichbarNachSteuern).not.toBeNull();
  });

  it("laufendes Mietverhältnis im Bestand zählt als vermietet (15 % Kappung)", () => {
    const m = rechneSzenario(beispiel(), "VERMIETUNG", { ...MIT_BREMSE, laufendeKaltmieteCent: 60_000, kappung15: true }, STICHTAG).mieteVergleich!;
    expect(m.vermietetBeiKauf).toBe(true);
    expect(m.kappung?.runden).toEqual([69_000, 79_350, 84_000]);
  });

  it("ohne Wohnfläche nur die Spanne", () => {
    const m = rechneSzenario(beispiel(), "VERMIETUNG", { ...MIT_BREMSE, wohnflaecheHundertstelQm: null }, STICHTAG).mieteVergleich!;
    expect(m).toMatchObject({ geplantQmCent: null, vergleichMonatCent: null, bremse: null, einordnung: null });
  });
});
