import { describe, expect, it } from "vitest";
import type { KontoGrundlage } from "@/lib/mietkonto/forderungen";
import { berechneKonto } from "@/lib/mietkonto/konto";
import type { Zahlung } from "@/lib/mietkonto/verrechnung";
import { erledigtDurchZahlungAm, kuendigungsSchwelle, mahnungMoeglich, offenePosten } from "./regeln";

const tag = (s: string) => new Date(`${s}T00:00:00Z`);
const grundlage: KontoGrundlage = {
  beginn: tag("2026-09-01"),
  ende: null,
  stufen: [{ gueltigAb: tag("2026-09-01"), kaltmieteCent: 75000, nebenkostenVorauszahlungCent: 15000 }],
  anpassungen: [],
  abrechnungen: [],
  kontoAb: null,
  anfangssaldoCent: 0,
};
const p = (stichtag: string) => ({ stichtag: tag(stichtag), schonfristTage: 7 });
const zahlung = (datum: string, cent: number): Zahlung => ({ datum: tag(datum), betragCent: cent });

describe("Mahnwesen", () => {
  it("offene Posten: nur rückständige, älteste zuerst (Regel 1)", () => {
    const k = berechneKonto(grundlage, [zahlung("2026-09-03", 90000)], p("2026-11-05"));
    // Oktober (fällig 05.10.) rückständig, November (fällig 04.11.) noch in der Schonfrist
    expect(offenePosten(k.posten).map((x) => [x.schluessel, x.offenCent])).toEqual([["2026-10", 90000]]);
  });

  it("erledigt durch Zahlung am Tag, an dem alles gedeckt ist (Regel 4)", () => {
    const zahlungen = [zahlung("2026-09-03", 90000), zahlung("2026-10-20", 50000), zahlung("2026-11-02", 40000)];
    expect(erledigtDurchZahlungAm(grundlage, zahlungen, ["2026-10"], p("2026-11-03"))?.toISOString().slice(0, 10)).toBe("2026-11-02");
    expect(erledigtDurchZahlungAm(grundlage, zahlungen.slice(0, 2), ["2026-10"], p("2026-11-03"))).toBeNull();
    expect(erledigtDurchZahlungAm(grundlage, zahlungen, [], p("2026-11-03"))).toBeNull();
  });

  it("Mahnung erst nach einer nicht erledigten Erinnerung bei Rückstand (Regel 3)", () => {
    expect(mahnungMoeglich([], 100)).toBe(false);
    expect(mahnungMoeglich([{ art: "ERINNERUNG", erledigtAm: null }], 100)).toBe(true);
    expect(mahnungMoeglich([{ art: "ERINNERUNG", erledigtAm: tag("2026-11-02") }], 100)).toBe(false);
    expect(mahnungMoeglich([{ art: "ERINNERUNG", erledigtAm: null }], 0)).toBe(false);
  });

  it("Schwelle zur Kündigung: zwei aufeinanderfolgende Termine über einer Monatsmiete (Regel 5a)", () => {
    // September bezahlt, Oktober offen, November 800 € bezahlt → 900 € + 100 € offen = 1.000 € > 900 €
    const k = berechneKonto(grundlage, [zahlung("2026-09-03", 90000), zahlung("2026-11-04", 80000)], p("2026-11-20"));
    const s = kuendigungsSchwelle(k.posten, 90000);
    expect(s).toMatchObject({ erreicht: true, fall: "a", offenCent: 100000 });
    // nur Oktober offen: nicht erreicht
    const k2 = berechneKonto(grundlage, [zahlung("2026-09-03", 90000), zahlung("2026-11-04", 90000)], p("2026-11-20"));
    expect(kuendigungsSchwelle(k2.posten, 90000).erreicht).toBe(false);
  });

  it("Schwelle zur Kündigung: über mehr als zwei Termine mindestens zwei Monatsmieten (Regel 5b)", () => {
    // je Monat 450 € offen: zwei Folgemonate zusammen 900 € (nicht mehr als eine Monatsmiete), über vier Termine 1.800 €
    const posten = [8, 9, 10, 11].map((monat0) => ({
      schluessel: `2026-${String(monat0 + 1).padStart(2, "0")}`,
      art: "MIETE" as const,
      jahr: 2026,
      monat0,
      kaltmieteCent: 75000,
      nebenkostenCent: 15000,
      betragCent: 90000,
      faelligAm: tag(`2026-${String(monat0 + 1).padStart(2, "0")}-03`),
      gezahltCent: 45000,
      offenCent: 45000,
      zustand: "teilweise" as const,
      faellig: true,
      rueckstaendig: true,
    }));
    expect(kuendigungsSchwelle(posten, 90000)).toMatchObject({ erreicht: true, fall: "b", offenCent: 180000 });
    expect(kuendigungsSchwelle(posten.slice(0, 2), 90000).erreicht).toBe(false);
    expect(kuendigungsSchwelle(posten, 90001).erreicht).toBe(false);
  });
});
