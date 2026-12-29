// Thema „Darlehen und Vermögen“ (Paket „auswertungen“). Reine Funktion.
//
// Regeln:
// 1. Zinsen und Tilgung je Jahr sind die Buchungen dieser Kategorien, voll (auch bei Selbstnutzung): Es geht um das Darlehen, nicht um
//    die Vermietung.
// 2. Restschuld am Jahresende (im laufenden Jahr heute) nach `restschuld.ts`; die Summe gibt es nur, wenn sie für jedes Darlehen feststeht.
// 3. Kaufpreis = Summe der Kaufpreise der bis zum Stichtag gekauften Einheiten, auch der selbst genutzten. Einheiten ohne Kaufpreis oder
//    Kaufdatum fehlen darin, `umfang` nennt sie; ohne eine einzige mit beidem gibt es keine Summe.
// 4. Rechnerisches Eigenkapital = Kaufpreis − Restschuld, beides über dieselben Einheiten: die mit Kaufpreis und bekannter Restschuld aller
//    Darlehen. Ein Darlehen am Objekt mit mehreren Einheiten gehört zu allen; fehlt eine, fehlt das ganze Objekt, sonst wäre das
//    Eigenkapital um die Schuld zu hoch. Beispiel: A 200.000 € mit 50.000 € Restschuld, B ohne Kaufpreis mit 80.000 € → 150.000 € über 1 von 2.
//    Keine Bewertung: Wertänderungen und Kaufnebenkosten kennt die App nicht.

import { summe, type Gezaehlt } from "./bewegungen";
import { selbstAnteile } from "@/lib/steuer/selbst-anteile";
import { mitUmfang, stichtagIm } from "./kennzahlen";
import { restschuldAm } from "./restschuld";
import type { DarlehenDaten, DarlehenStamm, Kennzahl, Rahmen, Restschuld, VermoegenJahr, Weggelassen } from "./typen";

interface Kaufpreise {
  /** Einheit → Kaufpreis (Anteil des Eigentümers) */
  dabei: Map<string, number>;
  ohne: Weggelassen[];
}

/** Bis zum Stichtag gekaufte Einheiten der Auswahl (Regel 3) */
function kaufpreiseAm(r: Rahmen, tag: Date): Kaufpreise {
  const k: Kaufpreise = { dabei: new Map(), ohne: [] };
  for (const e of r.einheiten) {
    if (!r.gewaehlteEinheiten.has(e.id) || (e.kaufdatum && e.kaufdatum.getTime() > tag.getTime())) continue;
    if (e.kaufpreisCent === null || !e.kaufdatum) k.ohne.push({ grund: e.kaufpreisCent === null ? "Kaufpreis" : "Kaufdatum", ort: e.titel, wohnungId: e.id });
    else k.dabei.set(e.id, r.teil(e.kaufpreisCent, { wohnungId: e.id, wohnobjektId: null }));
  }
  return k;
}

const alsText = (w: Weggelassen) => `${w.grund}: ${w.ort}`;
const zusammen = (m: ReadonlyMap<string, number>) => summe([...m.values()], (x) => x);

/** Regel 4; `rest` ist die Restschuld je Darlehen am Stichtag */
function eigenkapital(r: Rahmen, k: Kaufpreise, darlehen: readonly DarlehenStamm[], rest: readonly Restschuld[], jahr: number, fehlend: readonly string[]): Pick<VermoegenJahr, "eigenkapitalCent" | "eigenkapitalAus"> {
  const { einheitVon } = selbstAnteile(r.einheiten, r.objekte, jahr);
  const titel = new Map(r.einheiten.map((e) => [e.id, e]));
  const dabei = new Map(k.dabei);
  const weg = [...k.ohne];
  const von = dabei.size + weg.length;
  const amObjekt = (id: string | null) => [...dabei.keys()].filter((e) => titel.get(e)?.wohnobjektId === id);
  const lasseWeg = (einheiten: readonly string[], grund: string) => {
    for (const id of einheiten) if (dabei.delete(id)) weg.push({ grund, ort: titel.get(id)?.titel ?? "", wohnungId: id });
  };
  darlehen.forEach((d, i) => {
    const einheit = einheitVon(d);
    if (rest[i].cent === null) lasseWeg(einheit ? [einheit] : amObjekt(d.wohnobjektId), "bekannte Restschuld");
  });
  darlehen.forEach((d, i) => {
    if (einheitVon(d) || !rest[i].cent) return;
    if (weg.some((w) => titel.get(w.wohnungId ?? "")?.wohnobjektId === d.wohnobjektId)) lasseWeg(amObjekt(d.wohnobjektId), "vollständige Angaben am ganzen Objekt (gemeinsames Darlehen)");
  });
  if (dabei.size === 0) {
    const fehlt = [...k.ohne.map(alsText), ...fehlend];
    return { eigenkapitalCent: { wert: null, fehlt: fehlt.length > 0 ? fehlt : ["Am Stichtag keine gekaufte Einheit im Bestand."] }, eigenkapitalAus: null };
  }
  let restschuldCent = 0;
  const benannt = new Set(weg.map((w) => w.wohnungId));
  darlehen.forEach((d, i) => {
    const einheit = einheitVon(d);
    if (einheit ? dabei.has(einheit) : amObjekt(d.wohnobjektId).length > 0) restschuldCent += rest[i].cent ?? 0;
    // Darlehen einer Einheit, die am Stichtag noch nicht gekauft war, bzw. eines Objekts ohne gekaufte Einheit
    else if (rest[i].cent && !(einheit ? benannt.has(einheit) : weg.some((w) => titel.get(w.wohnungId ?? "")?.wohnobjektId === d.wohnobjektId))) weg.push({ grund: "Darlehen ohne gekaufte Einheit", ort: `${d.bank}, ${d.ortTitel}`, wohnungId: null });
  });
  const kaufpreisCent = zusammen(dabei);
  return { eigenkapitalCent: mitUmfang({ wert: kaufpreisCent - restschuldCent, fehlt: [] }, dabei.size, von, weg), eigenkapitalAus: { kaufpreisCent, restschuldCent } };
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
      const k = kaufpreiseAm(r, stichtag);
      const kaufpreisCent: Kennzahl =
        k.dabei.size === 0 && k.ohne.length > 0 ? { wert: null, fehlt: k.ohne.map(alsText) } : mitUmfang({ wert: zusammen(k.dabei), fehlt: [] }, k.dabei.size, k.dabei.size + k.ohne.length, k.ohne);
      return {
        jahr,
        stichtag,
        zinsenCent: summe(eigene, (b) => (b.kategorie === "DARLEHENSZINSEN" ? b.cent : 0)),
        tilgungCent: summe(eigene, (b) => (b.kategorie === "TILGUNG" ? b.cent : 0)),
        restschuldCent,
        kaufpreisCent,
        ...eigenkapital(r, k, darlehen, zeilen.map((z) => z.jahre[i]), jahr, fehlend),
      };
    }),
    darlehen: zeilen,
  };
}
