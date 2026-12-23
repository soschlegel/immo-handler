// Erkenner für gemerkte Aufteilungen (Paket „aufteilen“): jede Regel positiv und negativ.
import { describe, expect, it } from "vitest";
import { erkenne } from "./erkenner";
import type { ErkennUmsatz, Kontext, KontextAufteilung } from "./typen";

const umsatz = (x: Partial<ErkennUmsatz> = {}): ErkennUmsatz => ({
  nr: 1,
  datum: new Date("2026-05-15T00:00:00Z"),
  wertstellung: null,
  betragCent: -3647,
  gegenseite: "Gemeinde Musterdorf",
  zweck: "501000000099/Grundsteuer Rate 2026",
  buchungstext: "",
  iban: "DE02370502990000684712",
  konto: null,
  kategorie: null,
  ibanHash: "h-gemeinde",
  ...x,
});
const aufteilung = (x: Partial<KontextAufteilung> = {}): KontextAufteilung => ({
  id: "z1",
  ibanHash: "h-gemeinde",
  schluessel: "501000000099",
  kategorie: "GRUNDSTEUER",
  regel: "GRUNDSTEUER",
  teile: [
    { wohnungId: "wA", promille: null, flaecheHundertstel: 6000 },
    { wohnungId: "wB", promille: null, flaecheHundertstel: 4000 },
  ],
  ...x,
});
const kontext = (x: Partial<Kontext> = {}): Kontext => ({
  mietverhaeltnisse: [],
  darlehen: [],
  hausgeld: [],
  grundsteuern: [
    { wohnungId: "wA", jahr: 2026, betragCent: 7295, aktenzeichen: null },
    { wohnungId: "wB", jahr: 2026, betragCent: 7297, aktenzeichen: null },
  ],
  grundsteuerZuordnungen: [],
  aufteilungen: [aufteilung()],
  grundsteuerGebucht: [
    { wohnungId: "wA", monat: "2026-02", cent: 1823, verknuepft: true },
    { wohnungId: "wB", monat: "2026-02", cent: 1824, verknuepft: true },
  ],
  ...x,
});

describe("gemerkte Aufteilung erkennen", () => {
  it("Gegenkonto und Schlüssel passen, offene Rate, Jahresbeträge erfasst → sicher mit ausgerechneten Zeilen", () => {
    const v = erkenne(umsatz(), kontext());
    expect(v).toMatchObject({ art: "AUFTEILUNG", sicher: true, aufteilung: { zuordnungId: "z1", zeilen: [{ wohnungId: "wA", betragCent: 1824 }, { wohnungId: "wB", betragCent: 1823 }] } });
  });

  it("Schlüssel fehlt im Zweck, anderes Gegenkonto oder Eingang → keine Aufteilung", () => {
    expect(erkenne(umsatz({ zweck: "777/Grundsteuer Rate 2026" }), kontext()).art).toBe("GRUNDSTEUER");
    expect(erkenne(umsatz({ ibanHash: "h-anders" }), kontext()).art).toBe("GRUNDSTEUER");
    expect(erkenne(umsatz({ betragCent: 3647 }), kontext()).art).not.toBe("AUFTEILUNG");
  });

  it("ohne Schlüssel: greift nicht, wenn der Zweck das Kassenzeichen einer einzelnen Einheit nennt", () => {
    const ctx = kontext({ aufteilungen: [aufteilung({ schluessel: null })], grundsteuerZuordnungen: [{ kassenzeichen: "2212345678", wohnungId: "wC", ibanHash: "h-gemeinde" }] });
    expect(erkenne(umsatz({ zweck: "Grundsteuer 2026" }), ctx).art).toBe("AUFTEILUNG");
    expect(erkenne(umsatz({ zweck: "22/123/45678/Grundsteuer Rate 2026" }), ctx).art).toBe("GRUNDSTEUER");
  });

  it("nicht sicher: Rate passt nicht, Jahresbetrag fehlt, andere Regel", () => {
    expect(erkenne(umsatz({ betragCent: -5000 }), kontext())).toMatchObject({ art: "AUFTEILUNG", sicher: false, aufteilung: { hinweise: ["raten_weichen_ab"] } });
    const ohneB = kontext({ grundsteuern: [{ wohnungId: "wA", jahr: 2026, betragCent: 7295, aktenzeichen: null }] });
    expect(erkenne(umsatz(), ohneB)).toMatchObject({ art: "AUFTEILUNG", sicher: false, aufteilung: { zeilen: null, hinweise: ["jahresbetrag_fehlt"] } });
    const flaeche = erkenne(umsatz(), kontext({ aufteilungen: [aufteilung({ regel: "WOHNFLAECHE" })] }));
    expect(flaeche).toMatchObject({ sicher: false, aufteilung: { zeilen: [{ betragCent: 2188 }, { betragCent: 1459 }] } });
    const fest = erkenne(umsatz(), kontext({ aufteilungen: [aufteilung({ regel: "FEST", teile: [{ wohnungId: "wA", promille: 250, flaecheHundertstel: null }, { wohnungId: "wB", promille: 750, flaecheHundertstel: null }] })] }));
    expect(fest).toMatchObject({ sicher: false, aufteilung: { zeilen: [{ betragCent: 912 }, { betragCent: 2735 }] } });
  });

  it("ein Wohnobjekt als Teil: nach Grundsteuer kein Vorschlag für die Beträge", () => {
    const v = erkenne(umsatz(), kontext({ aufteilungen: [aufteilung({ teile: [{ wohnobjektId: "o1", promille: null, flaecheHundertstel: null }, { wohnungId: "wB", promille: null, flaecheHundertstel: null }] })] }));
    expect(v).toMatchObject({ art: "AUFTEILUNG", sicher: false, aufteilung: { zeilen: null, hinweise: ["nur_einheiten"] } });
  });
});
