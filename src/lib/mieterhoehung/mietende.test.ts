import { describe, expect, it } from "vitest";
import { offeneErhoehungHinweise, stichtagBisEnde, stufenBisEnde, stufenNachEndeHinweis } from "./mietende";

const tag = (s: string) => new Date(`${s}T00:00:00Z`);
const stufen = [{ gueltigAb: tag("2024-01-01") }, { gueltigAb: tag("2027-05-31") }, { gueltigAb: tag("2027-06-01") }];
const ende = tag("2027-05-31");

describe("Mietende und Mietanpassung", () => {
  it("Stichtag und Stufen höchstens bis zum letzten Tag", () => {
    expect(stichtagBisEnde(tag("2027-07-01"), ende)).toEqual(ende);
    expect(stichtagBisEnde(tag("2027-03-01"), ende)).toEqual(tag("2027-03-01"));
    expect(stichtagBisEnde(tag("2027-07-01"), null)).toEqual(tag("2027-07-01"));
    expect(stufenBisEnde(stufen, ende)).toHaveLength(2);
    expect(stufenBisEnde(stufen, null)).toHaveLength(3);
  });

  it("Hinweis auf Stufen nach dem Ende nur, wenn es sie gibt", () => {
    expect(stufenNachEndeHinweis(stufen, ende)).toContain("ab 01.06.2027");
    expect(stufenNachEndeHinweis(stufen.slice(0, 2), ende)).toBeNull();
    expect(stufenNachEndeHinweis(stufen, null)).toBeNull();
  });

  it("offene Schreiben: Ende vor bzw. nach Beginn der neuen Miete; ohne Ende kein Hinweis", () => {
    const m = { art: "VERGLEICHSMIETE" as const, datum: tag("2027-03-02"), wirksamAb: tag("2027-06-01") };
    expect(offeneErhoehungHinweise(ende, [m])[0]).toMatch(/^Mieterhöhungsverlangen vom 02\.03\.2027: noch offen, .* bevor die neue Miete am 01\.06\.2027 gelten würde/);
    expect(offeneErhoehungHinweise(tag("2027-09-30"), [m])[0]).toContain("nur vom 01.06.2027 bis dahin");
    expect(offeneErhoehungHinweise(null, [m])).toEqual([]);
  });
});
