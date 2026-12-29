// Thema „Darlehen und Vermögen“ (Paket „auswertungen“). Reine Funktion.
//
// Regeln:
// 1. Zinsen und Tilgung je Jahr sind die Buchungen dieser Kategorien, voll (auch bei Selbstnutzung): Es geht um das Darlehen, nicht um
//    die Vermietung.
// 2. Restschuld am Jahresende (im laufenden Jahr heute) nach `restschuld.ts`; die Summe gibt es nur, wenn sie für jedes Darlehen feststeht.
// 3. Kaufpreis = Summe der Kaufpreise der bis zum Stichtag gekauften Einheiten, auch der selbst genutzten. Fehlt Kaufpreis oder
//    Kaufdatum einer Einheit, gibt es keine Summe.
// 4. Rechnerisches Eigenkapital = Kaufpreis − Restschuld. Keine Bewertung: Wertänderungen und Kaufnebenkosten kennt die App nicht.

import { summe, type Gezaehlt } from "./bewegungen";
import { stichtagIm } from "./kennzahlen";
import { restschuldAm } from "./restschuld";
import type { DarlehenDaten, DarlehenStamm, Kennzahl, Rahmen, Restschuld } from "./typen";

function kaufpreisSumme(r: Rahmen, tag: Date): Kennzahl {
  const fehlt: string[] = [];
  let wert = 0;
  for (const e of r.einheiten) {
    if (!r.gewaehlteEinheiten.has(e.id) || (e.kaufdatum && e.kaufdatum.getTime() > tag.getTime())) continue;
    if (e.kaufpreisCent === null) fehlt.push(`Kaufpreis: ${e.titel}`);
    else if (!e.kaufdatum) fehlt.push(`Kaufdatum: ${e.titel}`);
    else wert += r.teil(e.kaufpreisCent, { wohnungId: e.id, wohnobjektId: null });
  }
  return fehlt.length > 0 ? { wert: null, fehlt } : { wert, fehlt: [] };
}

export function rechneDarlehenVermoegen(jahre: readonly number[], gezaehlt: readonly Gezaehlt[], darlehen: readonly DarlehenStamm[], r: Rahmen): DarlehenDaten {
  const mitAnteil = (d: DarlehenStamm, s: Restschuld): Restschuld => (s.cent === null ? s : { ...s, cent: r.teil(s.cent, d) });
  const zeilen = darlehen.map((d) => ({
    id: d.id,
    bank: d.bank,
    ort: d.ortTitel,
    betragCent: r.teil(d.betragCent, d),
    zinssatzTausendstel: d.zinssatzTausendstel,
    zinsbindungBis: d.zinsbindungBis,
    restBeiZinsbindungsende: d.zinsbindungBis ? mitAnteil(d, restschuldAm(d, d.zinsbindungBis)) : null,
    jahre: jahre.map((jahr) => ({ jahr, ...mitAnteil(d, restschuldAm(d, stichtagIm(jahr, r.heute))) })),
  }));
  return {
    jahre: jahre.map((jahr, i) => {
      const stichtag = stichtagIm(jahr, r.heute);
      const eigene = gezaehlt.filter((b) => b.jahr === jahr && b.art === "AUSGABE");
      const fehlend = zeilen.flatMap((z) => (z.jahre[i].cent === null ? [`${z.jahre[i].fehlt}: ${z.bank} (${z.ort})`] : []));
      const restschuldCent: Kennzahl = fehlend.length > 0 ? { wert: null, fehlt: fehlend } : { wert: summe(zeilen, (z) => z.jahre[i].cent ?? 0), fehlt: [] };
      const kaufpreisCent = kaufpreisSumme(r, stichtag);
      return {
        jahr,
        stichtag,
        zinsenCent: summe(eigene, (b) => (b.kategorie === "DARLEHENSZINSEN" ? b.cent : 0)),
        tilgungCent: summe(eigene, (b) => (b.kategorie === "TILGUNG" ? b.cent : 0)),
        restschuldCent,
        kaufpreisCent,
        eigenkapitalCent:
          kaufpreisCent.wert === null || restschuldCent.wert === null
            ? { wert: null, fehlt: [...kaufpreisCent.fehlt, ...restschuldCent.fehlt] }
            : { wert: kaufpreisCent.wert - restschuldCent.wert, fehlt: [] },
      };
    }),
    darlehen: zeilen,
  };
}
