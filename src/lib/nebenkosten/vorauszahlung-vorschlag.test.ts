import { describe, expect, it } from "vitest";
import { anteilCent } from "./teilen";
import { MELDUNG_VORSCHLAG_BEENDET, meldungVorschlagEndet, neueVorauszahlung, vorschlagEntfaellt, type VorschlagsPosten } from "./vorauszahlung-vorschlag";

const d = (s: string) => new Date(`${s}T00:00:00Z`);

// Einheit: Müll 720,00 € im Haus, ein Drittel → 240,00 €; Heizung laut Messdienst 640,00 € (direkt).
function posten(zeitMuell: { zaehler: number; nenner: number }, zeitHeiz: { zaehler: number; nenner: number }): VorschlagsPosten[] {
  return [
    { bezeichnung: "Müll", umlagefaehig: true, kostenart: 8, gesamtbetragCent: 72_000, anteil: { zaehler: 1, nenner: 3 }, zeit: zeitMuell, betragCent: anteilCent(24_000, zeitMuell.zaehler, zeitMuell.nenner) },
    { bezeichnung: "Heizung", umlagefaehig: true, kostenart: 6, gesamtbetragCent: 274_000, anteil: { zaehler: 64_000, nenner: 274_000 }, zeit: zeitHeiz, betragCent: anteilCent(64_000, zeitHeiz.zaehler, zeitHeiz.nenner) },
    { bezeichnung: "Verwaltung", umlagefaehig: false, kostenart: null, gesamtbetragCent: null, anteil: null, zeit: null, betragCent: 50_000 },
  ];
}

/** Bisherige Regel (Hochrechnung der Kosten des Mieters nach Tagen) zum Vergleich. */
const nachTagenAlt = (p: VorschlagsPosten[], tage: number) => anteilCent(anteilCent(p.filter((x) => x.umlagefaehig).reduce((s, x) => s + x.betragCent, 0), 365, tage), 1, 1200) * 100;

describe("Vorschlag neue Vorauszahlung aus den Jahreskosten der Einheit", () => {
  it("ganzes Jahr: Kosten der Einheit = Kosten des Mieters", () => {
    const p = posten({ zaehler: 365, nenner: 365 }, { zaehler: 1, nenner: 1 });
    const v = neueVorauszahlung({ posten: p, co2AnteilCent: 0, zeitraumTage: 365, mietzeitTage: 365 })!;
    expect(v.einheitCent).toBe(88_000);
    expect(v.monatCent).toBe(7_300); // 880,00 / 12 = 73,33 → 73 €
    expect(nachTagenAlt(p, 365)).toBe(7_300);
    expect(v.nachTagen).toEqual([]);
    expect(v.soGerechnet).toContain("Jahreskosten der Einheit 880,00");
  });

  it("Teiljahr im Winter (Gradtage 530 Promille): nicht mehr zu hoch", () => {
    const p = posten({ zaehler: 120, nenner: 365 }, { zaehler: 530, nenner: 1000 });
    const v = neueVorauszahlung({ posten: p, co2AnteilCent: 0, zeitraumTage: 365, mietzeitTage: 120 })!;
    expect(nachTagenAlt(p, 120)).toBe(10_600); // vorher 106 €
    expect(v.monatCent).toBe(7_300); // jetzt 73 €
  });

  it("Teiljahr im Sommer (Gradtage 470 Promille): nicht mehr zu niedrig", () => {
    const p = posten({ zaehler: 245, nenner: 365 }, { zaehler: 470, nenner: 1000 });
    const v = neueVorauszahlung({ posten: p, co2AnteilCent: 0, zeitraumTage: 365, mietzeitTage: 245 })!;
    expect(nachTagenAlt(p, 245)).toBe(5_700); // vorher 57 €
    expect(v.monatCent).toBe(7_300);
    expect(v.einheitCent).toBe(88_000);
  });

  it("Leerstand vorher: zählt mit, Posten ohne Aufteilung werden nach Tagen hochgerechnet und genannt", () => {
    const p = [
      ...posten({ zaehler: 245, nenner: 365 }, { zaehler: 470, nenner: 1000 }),
      { bezeichnung: "Gartenpflege", umlagefaehig: true, kostenart: 10, gesamtbetragCent: null, anteil: null, zeit: null, betragCent: 12_000 },
    ];
    const v = neueVorauszahlung({ posten: p, co2AnteilCent: 0, zeitraumTage: 365, mietzeitTage: 245 })!;
    expect(v.einheitCent).toBe(88_000 + anteilCent(12_000, 365, 245));
    expect(v.nachTagen).toEqual(["Gartenpflege"]);
    expect(v.soGerechnet).toContain("nach Tagen hochgerechnet: Gartenpflege");
  });

  it("Betrag passt nicht zu Gesamtbetrag × Anteil: Betrag ÷ Zeitanteil", () => {
    const p: VorschlagsPosten[] = [{ bezeichnung: "Wasser", umlagefaehig: true, kostenart: 2, gesamtbetragCent: 30_000, anteil: { zaehler: 85, nenner: 1000 }, zeit: { zaehler: 1, nenner: 2 }, betragCent: 10_000 }];
    expect(neueVorauszahlung({ posten: p, co2AnteilCent: 0, zeitraumTage: 365, mietzeitTage: 182 })!.einheitCent).toBe(20_000);
  });

  it("CO2-Anteil des Vermieters im Verhältnis der Heizkosten aufs Jahr", () => {
    const p = posten({ zaehler: 245, nenner: 365 }, { zaehler: 470, nenner: 1000 });
    const v = neueVorauszahlung({ posten: p, co2AnteilCent: 4_700, zeitraumTage: 365, mietzeitTage: 245 })!;
    expect(v.co2JahrCent).toBe(10_000); // 47,00 × 640,00 / 300,80
    expect(v.jahrCent).toBe(78_000);
    expect(v.monatCent).toBe(6_500);
    expect(v.soGerechnet).toContain("CO2-Anteil");
  });

  it("ohne Kosten kein Vorschlag", () => {
    expect(neueVorauszahlung({ posten: [], co2AnteilCent: 0, zeitraumTage: 365, mietzeitTage: 365 })).toBeNull();
    expect(neueVorauszahlung({ posten: posten({ zaehler: 0, nenner: 365 }, { zaehler: 0, nenner: 1 }).map((x) => ({ ...x, umlagefaehig: false })), co2AnteilCent: 0, zeitraumTage: 365, mietzeitTage: 0 })).toBeNull();
  });
});

describe("kein Vorschlag für beendete Mietverhältnisse", () => {
  const bis = d("2025-12-31");
  it("Ende im Abrechnungszeitraum oder vor heute → entfällt", () => {
    expect(vorschlagEntfaellt(d("2025-04-30"), bis, d("2026-12-23"))).toBe(MELDUNG_VORSCHLAG_BEENDET);
    expect(vorschlagEntfaellt(d("2026-06-30"), bis, d("2026-12-23"))).toBe(MELDUNG_VORSCHLAG_BEENDET);
  });
  it("unbefristet → Vorschlag bleibt", () => {
    expect(vorschlagEntfaellt(null, bis, d("2026-12-23"))).toBeNull();
  });
  // Paket „einstieg2“ (Entscheidung des Eigentümers): entfällt, sobald ein Ende eingetragen ist – auch in der Zukunft.
  it("Ende in der Zukunft (gekündigt) oder heute → entfällt mit Datum im Grund", () => {
    expect(vorschlagEntfaellt(d("2027-06-30"), bis, d("2026-12-23"))).toBe(meldungVorschlagEndet(d("2027-06-30")));
    expect(vorschlagEntfaellt(d("2027-06-30"), bis, d("2026-12-23"))).toContain("endet am 30.06.2027");
    expect(vorschlagEntfaellt(d("2026-12-23"), bis, d("2026-12-23"))).toContain("endet am 23.12.2026");
  });
});
