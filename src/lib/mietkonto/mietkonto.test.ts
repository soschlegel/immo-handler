import { describe, expect, it } from "vitest";
import { berechneKonto } from "./konto";
import { erzeugeForderungen, kontoBeginn, type KontoGrundlage } from "./forderungen";
import { monatsSoll, stufeAm, type Stufe } from "./stufen";
import { istRueckstaendig, verrechne } from "./verrechnung";
import { bundesweiteFeiertage, dritterWerktag, istZahlungsWerktag, ostersonntag } from "./werktage";
import { teileMietzahlung, teileMietzahlungAm } from "./zahlung";

const d = (s: string) => new Date(`${s}T00:00:00Z`);
const iso = (x: Date | null | undefined) => x?.toISOString().slice(0, 10) ?? null;
const stufe = (ab: string, kalt: number, nk: number | null = null): Stufe => ({ gueltigAb: d(ab), kaltmieteCent: kalt, nebenkostenVorauszahlungCent: nk });

function grundlage(p: Partial<KontoGrundlage> & { beginn: Date }): KontoGrundlage {
  return { ende: null, stufen: [], anpassungen: [], abrechnungen: [], kontoAb: null, anfangssaldoCent: 0, ...p };
}

describe("Werktage und Fälligkeit", () => {
  it("Ostersonntag", () => {
    expect(iso(ostersonntag(2024))).toBe("2024-03-31");
    expect(iso(ostersonntag(2025))).toBe("2025-04-20");
    expect(iso(ostersonntag(2026))).toBe("2026-04-05");
    expect(iso(ostersonntag(2027))).toBe("2027-03-28");
    expect(iso(ostersonntag(2038))).toBe("2038-04-25");
    expect(iso(ostersonntag(2000))).toBe("2000-04-23");
  });

  it("bundesweite Feiertage 2026", () => {
    expect(bundesweiteFeiertage(2026).map(iso)).toEqual([
      "2026-01-01",
      "2026-04-03",
      "2026-04-06",
      "2026-05-01",
      "2026-05-14",
      "2026-05-25",
      "2026-10-03",
      "2026-12-25",
      "2026-12-26",
    ]);
  });

  it("Samstag und Sonntag zählen nicht, Feiertage nicht", () => {
    expect(istZahlungsWerktag(d("2026-08-01"))).toBe(false); // Samstag
    expect(istZahlungsWerktag(d("2026-08-02"))).toBe(false); // Sonntag
    expect(istZahlungsWerktag(d("2026-08-03"))).toBe(true);
    expect(istZahlungsWerktag(d("2026-05-01"))).toBe(false); // Freitag, 1. Mai
  });

  it("dritter Werktag: gewöhnlicher Monat, Monatsanfang am Wochenende, um Feiertage", () => {
    expect(iso(dritterWerktag(2026, 6))).toBe("2026-07-03"); // Mi 1., Do 2., Fr 3.
    expect(iso(dritterWerktag(2026, 2))).toBe("2026-03-04"); // 1. ist Sonntag
    expect(iso(dritterWerktag(2026, 7))).toBe("2026-08-05"); // 1. ist Samstag – zählt nicht
    expect(iso(dritterWerktag(2026, 0))).toBe("2026-01-06"); // Neujahr (Do), Fr 2., Mo 5., Di 6.
    expect(iso(dritterWerktag(2027, 0))).toBe("2027-01-06"); // Neujahr (Fr)
    expect(iso(dritterWerktag(2026, 4))).toBe("2026-05-06"); // 1. Mai (Fr)
    expect(iso(dritterWerktag(2026, 3))).toBe("2026-04-07"); // Karfreitag 3.4., Ostermontag 6.4.
    expect(iso(dritterWerktag(2024, 3))).toBe("2024-04-04"); // Ostermontag 1.4.
    expect(iso(dritterWerktag(2025, 9))).toBe("2025-10-06"); // 3. Oktober (Fr)
  });
});

describe("Stufen und Monats-Soll", () => {
  it("am Tag gültige Stufe, vor der ersten die erste", () => {
    const stufen = [stufe("2026-03-11", 130_000), stufe("2026-01-01", 100_000)];
    expect(stufeAm(stufen, d("2026-03-10"))?.kaltmieteCent).toBe(100_000);
    expect(stufeAm(stufen, d("2026-03-11"))?.kaltmieteCent).toBe(130_000);
    expect(stufeAm(stufen, d("2025-12-01"))?.kaltmieteCent).toBe(100_000);
    expect(stufeAm([], d("2026-01-01"))).toBeNull();
  });

  it("ganzer Monat = Betrag der Stufe, leere Vorauszahlung = 0", () => {
    expect(monatsSoll({ beginn: d("2026-01-01"), ende: null }, [stufe("2026-01-01", 90_000)], 2026, 1)).toEqual({
      kaltmieteCent: 90_000,
      nebenkostenCent: 0,
      tage: 28,
      monatstage: 28,
      anteilig: false,
    });
  });

  it("Einzug am 15. im Schaltjahr: 15/29 Tage", () => {
    const s = monatsSoll({ beginn: d("2024-02-15"), ende: null }, [stufe("2024-02-15", 290_000, 29_000)], 2024, 1)!;
    expect(s).toMatchObject({ kaltmieteCent: 150_000, nebenkostenCent: 15_000, tage: 15, monatstage: 29, anteilig: true });
  });

  it("Einzug am letzten Tag des Monats: ein Tag", () => {
    const s = monatsSoll({ beginn: d("2026-01-31"), ende: null }, [stufe("2026-01-31", 310_000)], 2026, 0)!;
    expect(s).toMatchObject({ kaltmieteCent: 10_000, tage: 1, monatstage: 31 });
  });

  it("Auszug mitten im Monat, kaufmännisch gerundet", () => {
    const s = monatsSoll({ beginn: d("2025-01-01"), ende: d("2026-06-15") }, [stufe("2025-01-01", 90_000, 101)], 2026, 5)!;
    expect(s).toMatchObject({ kaltmieteCent: 45_000, nebenkostenCent: 51, tage: 15, anteilig: true }); // 50,5 Cent → 51
    expect(monatsSoll({ beginn: d("2025-01-01"), ende: d("2026-06-15") }, [stufe("2025-01-01", 90_000)], 2026, 6)).toBeNull();
  });

  it("Stufenwechsel mitten im Monat: taggenau je Stufe", () => {
    const s = monatsSoll({ beginn: d("2026-01-01"), ende: null }, [stufe("2026-01-01", 100_000), stufe("2026-03-11", 130_000)], 2026, 2)!;
    // (1.000 € × 10 + 1.300 € × 21) / 31 = 1.203,2258 € → 1.203,23 €
    expect(s).toMatchObject({ kaltmieteCent: 120_323, tage: 31, anteilig: true });
  });
});

describe("Forderungen", () => {
  it("ab Mietbeginn bis zum Monat des Stichtags; Fälligkeit nie vor dem Beginn", () => {
    const { forderungen } = erzeugeForderungen(grundlage({ beginn: d("2024-02-15"), stufen: [stufe("2024-02-15", 290_000)] }), d("2024-04-02"));
    expect(forderungen.map((f) => [f.schluessel, f.betragCent, iso(f.faelligAm)])).toEqual([
      ["2024-02", 150_000, "2024-02-15"],
      ["2024-03", 290_000, "2024-03-05"],
      ["2024-04", 290_000, "2024-04-04"],
    ]);
  });

  it("endet mit dem Mietende; Monats-Anpassung ersetzt die Beträge, auch auf 0", () => {
    const { forderungen } = erzeugeForderungen(
      grundlage({
        beginn: d("2026-01-01"),
        ende: d("2026-03-31"),
        stufen: [stufe("2026-01-01", 80_000, 15_000)],
        anpassungen: [{ monat: d("2026-02-01"), kaltmieteCent: 0, nebenkostenVorauszahlungCent: 0, grund: "Wasserschaden" }],
      }),
      d("2026-12-01"),
    );
    expect(forderungen.map((f) => [f.schluessel, f.betragCent, f.anpassung])).toEqual([
      ["2026-01", 95_000, null],
      ["2026-02", 0, "Wasserschaden"],
      ["2026-03", 95_000, null],
    ]);
  });

  it("Abrechnung: Nachzahlung als Forderung, Guthaben als Gutschrift", () => {
    const { forderungen, gutschriften } = erzeugeForderungen(
      grundlage({
        beginn: d("2026-01-01"),
        stufen: [stufe("2026-01-01", 50_000)],
        abrechnungen: [
          { id: "a", jahr: 2025, ergebnisCent: 12_000, faelligAm: d("2026-01-31") },
          { id: "b", jahr: 2024, ergebnisCent: -5_000, faelligAm: d("2026-01-20") },
          { id: "c", jahr: 2023, ergebnisCent: 0, faelligAm: d("2026-01-20") },
        ],
      }),
      d("2026-01-10"),
    );
    expect(forderungen.map((f) => f.schluessel)).toEqual(["2026-01", "abrechnung:a"]);
    expect(gutschriften).toMatchObject([{ schluessel: "abrechnung:b", betragCent: 5_000 }]);
  });

  it("Konto geführt ab: frühere Monate und Abrechnungen entfallen, Anfangssaldo als Forderung", () => {
    const g = grundlage({
      beginn: d("2020-05-01"),
      stufen: [stufe("2020-05-01", 70_000)],
      kontoAb: d("2026-03-10"),
      anfangssaldoCent: 30_000,
      abrechnungen: [{ id: "alt", jahr: 2024, ergebnisCent: 9_000, faelligAm: d("2025-10-01") }],
    });
    expect(iso(kontoBeginn(g))).toBe("2026-03-01");
    const { forderungen } = erzeugeForderungen(g, d("2026-04-01"));
    expect(forderungen.map((f) => [f.schluessel, f.betragCent])).toEqual([
      ["anfang", 30_000],
      ["2026-03", 70_000],
      ["2026-04", 70_000],
    ]);
    expect(iso(kontoBeginn(grundlage({ beginn: d("2026-05-20"), kontoAb: d("2026-01-01") })))).toBe("2026-05-01");
  });
});

describe("Verrechnung", () => {
  const g = grundlage({ beginn: d("2026-01-01"), stufen: [stufe("2026-01-01", 80_000, 20_000)] });
  const p = { stichtag: d("2026-02-20"), schonfristTage: 7 };

  it("Teilzahlung: älteste zuerst, Rest rückständig nach Schonfrist", () => {
    const k = berechneKonto(g, [{ datum: d("2026-01-05"), betragCent: 150_000 }], p);
    expect(k.posten.map((x) => [x.schluessel, x.zustand, x.offenCent])).toEqual([
      ["2026-01", "bezahlt", 0],
      ["2026-02", "teilweise", 50_000],
    ]);
    expect(k.saldoCent).toBe(-50_000);
    expect(k.rueckstandCent).toBe(50_000);
    expect(iso(k.rueckstandSeit)).toBe("2026-02-04");
    expect(iso(k.aeltesteOffene?.faelligAm)).toBe("2026-02-04");
  });

  it("innerhalb der Schonfrist offen, aber kein Rückstand", () => {
    const k = berechneKonto(g, [{ datum: d("2026-01-05"), betragCent: 100_000 }], { stichtag: d("2026-02-11"), schonfristTage: 7 });
    expect(k.posten[1]).toMatchObject({ zustand: "offen", faellig: true, rueckstaendig: false });
    expect(k.rueckstandCent).toBe(0);
    expect(istRueckstaendig(d("2026-02-04"), d("2026-02-12"), 7)).toBe(true);
  });

  it("Überzahlung wird Guthaben; Zahlung vor Fälligkeit deckt die Forderung", () => {
    const k = berechneKonto(g, [{ datum: d("2025-12-28"), betragCent: 230_000 }], p);
    expect(k.posten.every((x) => x.zustand === "bezahlt")).toBe(true);
    expect(k.saldoCent).toBe(30_000);
    expect(k.guthabenCent).toBe(30_000);
  });

  it("noch nicht fällige Miete des laufenden Monats zählt zum Saldo, nicht zum Rückstand", () => {
    const k = berechneKonto(g, [{ datum: d("2026-01-05"), betragCent: 100_000 }], { stichtag: d("2026-02-02"), schonfristTage: 7 });
    expect(k.saldoCent).toBe(-100_000);
    expect(k.nichtFaelligCent).toBe(100_000);
    expect(k.rueckstandCent).toBe(0);
    expect(k.posten[1].faellig).toBe(false);
  });

  it("Guthaben aus der Abrechnung und Erstattung heben sich auf", () => {
    const mitAbrechnung = { ...g, abrechnungen: [{ id: "x", jahr: 2025, ergebnisCent: -8_000, faelligAm: d("2026-01-31") }] };
    const ohneErstattung = berechneKonto(mitAbrechnung, [{ datum: d("2026-01-05"), betragCent: 200_000 }], p);
    expect(ohneErstattung.saldoCent).toBe(8_000);
    const mitErstattung = berechneKonto(
      mitAbrechnung,
      [
        { datum: d("2026-01-05"), betragCent: 200_000 },
        { datum: d("2026-02-10"), betragCent: -8_000 },
      ],
      p,
    );
    expect(mitErstattung.saldoCent).toBe(0);
  });

  it("Monat mit Betrag 0 gilt als bezahlt", () => {
    const k = verrechne(
      [{ schluessel: "2026-01", art: "MIETE", kaltmieteCent: 0, nebenkostenCent: 0, betragCent: 0, faelligAm: d("2026-01-06") }],
      [],
      [],
      p,
    );
    expect(k.posten[0]).toMatchObject({ zustand: "bezahlt", rueckstaendig: false });
    expect(k.saldoCent).toBe(0);
  });

  it("Zahlungen vor dem Kontobeginn zählen nicht", () => {
    const k = berechneKonto(
      { ...g, kontoAb: d("2026-02-01") },
      [
        { datum: d("2026-01-31"), betragCent: 100_000 },
        { datum: d("2026-02-03"), betragCent: 100_000 },
      ],
      p,
    );
    expect(k.posten.map((x) => x.schluessel)).toEqual(["2026-02"]);
    expect(k.saldoCent).toBe(0);
  });
});

describe("Mietzahlung aufteilen", () => {
  const s = { kaltmieteCent: 80_000, nebenkostenVorauszahlungCent: 15_000 };
  it("erst Miete, dann Vorauszahlung, Überschuss als Miete", () => {
    expect(teileMietzahlung(95_000, s)).toEqual({ mieteCent: 80_000, vorauszahlungCent: 15_000 });
    expect(teileMietzahlung(90_000, s)).toEqual({ mieteCent: 80_000, vorauszahlungCent: 10_000 });
    expect(teileMietzahlung(50_000, s)).toEqual({ mieteCent: 50_000, vorauszahlungCent: 0 });
    expect(teileMietzahlung(100_000, s)).toEqual({ mieteCent: 85_000, vorauszahlungCent: 15_000 });
    expect(teileMietzahlung(50_000, { kaltmieteCent: 40_000, nebenkostenVorauszahlungCent: null })).toEqual({ mieteCent: 50_000, vorauszahlungCent: 0 });
  });
  it("nach der am Zahlungsdatum gültigen Stufe", () => {
    const stufen = [stufe("2026-01-01", 80_000, 15_000), stufe("2026-04-01", 85_000, 18_000)];
    expect(teileMietzahlungAm(103_000, stufen, d("2026-03-31"))).toEqual({ mieteCent: 88_000, vorauszahlungCent: 15_000 });
    expect(teileMietzahlungAm(103_000, stufen, d("2026-04-01"))).toEqual({ mieteCent: 85_000, vorauszahlungCent: 18_000 });
  });
});
