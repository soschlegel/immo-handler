// Gemeinsame Testdaten der Kaufrechner-Tests (keine Tests selbst, nur von *.test.ts importiert).

import { type Eingaben, leseEingaben, type ObjektRahmen } from "./eingaben";

export const RAHMEN: ObjektRahmen = { wohnflaecheHundertstelQm: 8_000, baujahr: 1990, bundesland: "NW" };
export const STICHTAG = new Date(Date.UTC(2026, 11, 21));

/**
 * Handrechenbares Beispiel: Kaufpreis 300 000 € in NRW, Notar 2 %, kein Makler → Nebenkosten 19 500 + 6 000 =
 * 25 500 €, Gesamt 325 500 €. EK 55 500 €. Darlehen A 240 000 € zu 3 % ohne Tilgung (Zins 600 €/Monat, 7 200 €
 * im Jahr), Darlehen B 30 000 € zu 0 % mit 12 % Tilgung (Rate 300 €/Monat, 3 600 € Tilgung im Jahr).
 * Miete 1 000 €, nicht umlagefähig 50 €, Rücklage 12 €/m² bei 80 m² = 960 €, Mietausfall 2 % = 240 €.
 */
export function beispiel(teil: { miete?: number; investition?: number } = {}): Eingaben {
  return leseEingaben({
    kauf: { kaufpreisCent: 30_000_000, investitionCent: teil.investition ?? 0 },
    finanzierung: {
      eigenkapitalCent: 5_550_000 + (teil.investition ?? 0),
      darlehen: [
        { name: "A", betragCent: 24_000_000, sollzinsBp: 300, anfTilgungBp: 0 },
        { name: "B", betragCent: 3_000_000, sollzinsBp: 0, anfTilgungBp: 1_200, anschlusszinsBp: 0 },
      ],
    },
    vermietung: { kaltmieteMonatCent: teil.miete ?? 100_000, nichtUmlagefaehigMonatCent: 5_000 },
  });
}
