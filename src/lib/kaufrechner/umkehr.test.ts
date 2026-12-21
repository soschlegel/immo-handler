import { describe, expect, it } from "vitest";
import { type Eingaben, leseEingaben } from "./eingaben";
import { rechneSzenario } from "./szenario";
import { beispiel, RAHMEN, STICHTAG } from "./testhilfe";
import type { Umkehr } from "./typen";
import { eingabenMitKaufpreis, KAUFPREIS_TOLERANZ_CENT } from "./umkehr";

const mitMiete = (e: Eingaben, miete: number): Eingaben => ({
  ...e,
  vermietung: { ...e.vermietung, kaltmieteMonatCent: miete },
});
const vorwaerts = (e: Eingaben) => rechneSzenario(e, "VERMIETUNG", RAHMEN, STICHTAG).vermietung!;

function wert(u: Umkehr | undefined): number {
  if (u?.status !== "ok") throw new Error(`erwartet ok, erhalten ${JSON.stringify(u)}`);
  return u.wertCent;
}

describe("nötige Miete", () => {
  const e = beispiel();
  const u = rechneSzenario(e, "VERMIETUNG", RAHMEN, STICHTAG).umkehr!;

  it("nach Steuern trifft die Vorwärtsrechnung auf den Cent", () => {
    const m = wert(u.noetigeMieteNachSteuern);
    expect(vorwaerts(mitMiete(e, m)).ueberschussNachSteuernMonatCent).toBeGreaterThanOrEqual(0);
    expect(vorwaerts(mitMiete(e, m - 1)).ueberschussNachSteuernMonatCent).toBeLessThan(0);
    // Plausibel: etwas über 1 000 € (bei 1 000 € fehlen 13,60 € nach Steuern)
    expect(m).toBeGreaterThan(100_000);
    expect(m).toBeLessThan(105_000);
  });

  it("vor Steuern trifft die Vorwärtsrechnung auf den Cent", () => {
    const m = wert(u.noetigeMieteVorSteuern);
    expect(vorwaerts(mitMiete(e, m)).ueberschussVorSteuernMonatCent).toBeGreaterThanOrEqual(0);
    expect(vorwaerts(mitMiete(e, m - 1)).ueberschussVorSteuernMonatCent).toBeLessThan(0);
    expect(m).toBeGreaterThan(wert(u.noetigeMieteNachSteuern)); // Steuerersparnis senkt die nötige Miete
  });

  it("schon ohne Miete gedeckt → 0", () => {
    const frei = leseEingaben({ kauf: { kaufpreisCent: 10_000_000 }, finanzierung: { eigenkapitalCent: 20_000_000 } });
    const umk = rechneSzenario(frei, "VERMIETUNG", { ...RAHMEN, wohnflaecheHundertstelQm: null }, STICHTAG).umkehr!;
    expect(umk.noetigeMieteVorSteuern).toEqual({ status: "ok", wertCent: 0 });
  });

  it("100 % Mietausfall → nicht erreichbar", () => {
    const ausfall = { ...e, vermietung: { ...e.vermietung, mietausfallBp: 10_000 } };
    const umk = rechneSzenario(ausfall, "VERMIETUNG", RAHMEN, STICHTAG).umkehr!;
    expect(umk.noetigeMieteVorSteuern.status).toBe("nicht-erreichbar");
    expect(umk.noetigeMieteNachSteuern.status).toBe("nicht-erreichbar");
  });
});

describe("höchster Kaufpreis", () => {
  it("trifft die Vorwärtsrechnung innerhalb der Toleranz (1 Cent)", () => {
    const e = beispiel({ miete: 150_000 });
    const u = rechneSzenario(e, "VERMIETUNG", RAHMEN, STICHTAG).umkehr!;
    expect(KAUFPREIS_TOLERANZ_CENT).toBe(1);
    for (const [frage, feld] of [
      [u.hoechsterKaufpreisNachSteuern, "ueberschussNachSteuernMonatCent"],
      [u.hoechsterKaufpreisVorSteuern, "ueberschussVorSteuernMonatCent"],
    ] as const) {
      const p = wert(frage);
      expect(vorwaerts(eingabenMitKaufpreis(e, RAHMEN, p))[feld]).toBeGreaterThanOrEqual(0);
      expect(vorwaerts(eingabenMitKaufpreis(e, RAHMEN, p + KAUFPREIS_TOLERANZ_CENT))[feld]).toBeLessThan(0);
    }
  });

  it("Darlehen 1 deckt die Lücke, feste Rate skaliert mit", () => {
    const e = leseEingaben({
      kauf: { kaufpreisCent: 20_000_000 },
      finanzierung: {
        eigenkapitalCent: 4_000_000,
        darlehen: [{ betragCent: 18_000_000, tilgungsart: "rate", rateCent: 80_000 }],
      },
    });
    const neu = eingabenMitKaufpreis(e, RAHMEN, 40_000_000);
    const d = neu.finanzierung.darlehen[0]!;
    // Gesamt bei 400 000 €: 400 000 + 6,5 % + 2 % = 434 000 €; − EK 40 000 € = 394 000 €
    expect(d.betragCent).toBe(39_400_000);
    // Rate × 39 400 000 / 18 000 000 = 175 111,11 → 175 111
    expect(d.rateCent).toBe(175_111);
    expect(e.finanzierung.darlehen[0]?.rateCent).toBe(80_000); // Original unverändert
  });

  it("ohne Darlehen: legt eines an und findet einen Preis", () => {
    const e = leseEingaben({
      kauf: { kaufpreisCent: 20_000_000 },
      finanzierung: { eigenkapitalCent: 5_000_000 },
      vermietung: { kaltmieteMonatCent: 90_000 },
    });
    const u = rechneSzenario(e, "VERMIETUNG", RAHMEN, STICHTAG).umkehr!;
    const p = wert(u.hoechsterKaufpreisVorSteuern);
    const bei = eingabenMitKaufpreis(e, RAHMEN, p);
    expect(bei.finanzierung.darlehen).toHaveLength(1);
    expect(vorwaerts(bei).ueberschussVorSteuernMonatCent).toBeGreaterThanOrEqual(0);
    expect(vorwaerts(eingabenMitKaufpreis(e, RAHMEN, p + 1)).ueberschussVorSteuernMonatCent).toBeLessThan(0);
  });

  it("schon bei Kaufpreis 0 kein Überschuss → nicht erreichbar", () => {
    const e = leseEingaben({ vermietung: { kaltmieteMonatCent: 10_000, nichtUmlagefaehigMonatCent: 50_000 } });
    const u = rechneSzenario(e, "VERMIETUNG", RAHMEN, STICHTAG).umkehr!;
    expect(u.hoechsterKaufpreisVorSteuern.status).toBe("nicht-erreichbar");
    expect(u.hoechsterKaufpreisNachSteuern.status).toBe("nicht-erreichbar");
  });

  it("Eigenkapital reicht bis zur Obergrenze → unbegrenzt mit Grenze", () => {
    // Miete 1 000 € → Grenze 50 × 12 000 € = 600 000 €; EK 1 Mio. € deckt alles ohne Darlehen
    const e = leseEingaben({
      finanzierung: { eigenkapitalCent: 100_000_000 },
      vermietung: { kaltmieteMonatCent: 100_000 },
    });
    const u = rechneSzenario(e, "VERMIETUNG", RAHMEN, STICHTAG).umkehr!;
    expect(u.hoechsterKaufpreisVorSteuern).toEqual({ status: "unbegrenzt", grenzeCent: 60_000_000 });
  });

  it("nicht fallender Überschuss (wenig Zins, keine Tilgung, hohe AfA) → Hinweis", () => {
    const e = leseEingaben({
      kauf: { kaufpreisCent: 20_000_000, bodenanteilBp: 0, grunderwerbsteuerBp: 0, notarGrundbuchBp: 0 },
      finanzierung: { eigenkapitalCent: 0, darlehen: [{ betragCent: 20_000_000, sollzinsBp: 100, anfTilgungBp: 0, anschlusszinsBp: 100 }] },
      vermietung: { kaltmieteMonatCent: 100_000, grenzsteuersatzBp: 4_500, afaBp: 300 },
    });
    const erg = rechneSzenario(e, "VERMIETUNG", RAHMEN, STICHTAG);
    expect(erg.hinweise.some((h) => h.includes("nicht überall"))).toBe(true);
    // nach Steuern steigt der Überschuss mit dem Preis: −1 % Zins + 45 % × (1 % + 3 %) = +0,8 % → bis zur Grenze erfüllt
    expect(erg.umkehr?.hoechsterKaufpreisNachSteuern.status).toBe("unbegrenzt");
  });
});
