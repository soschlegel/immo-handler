// Kosten eines Hauses auf seine Einheiten und deren Zeiträume verteilen (Paket „nebenkosten“, Fall „Mehrparteienhaus
// im Alleineigentum“ und Stellplätze). Reine Funktionen in Cent.
//
// Regeln:
// 1. Beteiligt sind die gewählten Einheiten eines Postens, ohne Wahl alle Wohnungen und Häuser (Stellplätze nur,
//    wenn sie gewählt sind: eigene kleine Abrechnung nach demselben Verfahren).
// 2. Zwei Stufen, jede ohne Rundungsverlust (`teileNachGewichten`): erst der Betrag auf die Einheiten nach dem
//    Schlüssel, dann der Teil jeder Einheit auf ihre Zeiträume (`verteilung.ts`). Leerstand und Selbstnutzung bleiben
//    als eigene Zeilen beim Vermieter; die Summe aller Zeilen ist genau der Betrag.
// 3. Gewichte der ersten Stufe: Wohnfläche (Hundertstel m²), Einheiten (je 1), Miteigentum (Bruch, auf einen
//    gemeinsamen Nenner gebracht), Personen (Σ Personen × Tage je Einheit; Leerstand und Selbstnutzung zählen mit
//    einer Person – Agent, damit der Vermieter den Leerstand trägt), Verbrauch (Zähler im ganzen Zeitraum),
//    direkt (eingetragener Betrag je Einheit; die Summe muss den Betrag ergeben).
// 4. Zweite Stufe: Personen nach Personen × Tage, Verbrauch nach Zählern, sonst nach der Vorgabe der Kostenart
//    (Heizung: Zähler/Gradtage, Wasser: Zähler/Tage, Rest: Tage).
// 5. Fehlt eine nötige Angabe (Wohnfläche, Miteigentumsanteil, Verbrauch), wird der Posten nicht verteilt und die
//    Lücke genannt – nie still mit 0 gerechnet. Fehlt bei Personen eine Personenzahl, zählt das Mietverhältnis mit
//    einer Person und es gibt einen Hinweis.
// 6. Heiz- und Warmwasserkosten (Kostenart 4, 5, 6) verteilt die App für ein Haus nicht selbst (§ 7
//    HeizkostenV, nachgelesen am 22.12.2026: 50–70 % nach Verbrauch – das rechnet der Messdienst); nur „direkt“ mit
//    den Beträgen der Messdienst-Abrechnung je Einheit.
//
// Beispiel: Müllabfuhr 1.200,00 € nach Wohnfläche, Einheiten 80 m², 60 m², 60 m² → 480,00 €, 360,00 €, 360,00 €;
// die zweite Wohnung stand 01.01.–31.03. leer → Leerstand 88,77 € (90/365), Mieter 271,23 € (275/365).

import { istHeizOderWarmwasser, zaehlerArtenFuer } from "./kostenarten";
import { leseMiteigentum, type Bruch, type Umlageschluessel } from "./schluessel";
import { teileNachGewichten } from "./teilen";
import { verbrauchIm, type ZaehlerMitStaenden } from "./verbrauch";
import { teileAufZeitraeume, type ZeitAufteilung } from "./verteilung";
import type { Periode, Zeitraum } from "./zeit";

export interface HausPeriode extends Periode {
  /** Personenzahl des Mietverhältnisses (null = nicht angegeben) */
  personen: number | null;
}

export interface HausEinheit {
  id: string;
  bezeichnung: string;
  art: "WOHNUNG" | "HAUS" | "STELLPLATZ";
  flaecheHundertstel: number | null;
  miteigentumsanteil: string | null;
  perioden: HausPeriode[];
  zaehler: ZaehlerMitStaenden[];
}

export interface HausPosten {
  id: string;
  kostenart: number;
  bezeichnung: string;
  betragCent: number;
  schluessel: Umlageschluessel;
  zaehlerArt: string | null;
  /** nur DIREKT: Cent je Einheit */
  einzelbetraege: Record<string, number> | null;
  /** leer = alle Wohnungen und Häuser */
  einheitIds: string[];
}

export interface HausZeile {
  einheitId: string;
  periode: Periode;
  betragCent: number;
  /** Anteil der Einheit am Haus */
  anteil: Bruch;
  /** Anteil des Zeitraums an der Einheit */
  zeit: Bruch;
  aufteilung: ZeitAufteilung["art"];
  /** Betrag der Einheit im ganzen Zeitraum, Einheit der Mengen im Anteil und im Zeitanteil (Paket „schreiben2“) */
  einheitBetragCent: number;
  mengenEinheit: string | null;
  zeitEinheit: string | null;
  vermerk: string | null;
}

export type HausVerteilung = { ok: true; zeilen: HausZeile[]; hinweise: string[] } | { ok: false; fehler: string; hinweise: string[] };

function ggt(a: number, b: number): number {
  while (b) [a, b] = [b, a % b];
  return a;
}

export function beteiligte(p: Pick<HausPosten, "einheitIds">, einheiten: readonly HausEinheit[]): HausEinheit[] {
  if (p.einheitIds.length > 0) return einheiten.filter((e) => p.einheitIds.includes(e.id));
  return einheiten.filter((e) => e.art !== "STELLPLATZ");
}

const personenGewicht = (p: HausPeriode) => (p.art === "MIETE" ? (p.personen ?? 1) : 1) * p.tage;

type Stufe1 = { ok: true; gewichte: number[]; mengenEinheit?: string | null; hinweise: string[] } | { ok: false; fehler: string };

function ersteStufe(p: HausPosten, einheiten: readonly HausEinheit[], zeitraum: Zeitraum): Stufe1 {
  switch (p.schluessel) {
    case "WOHNFLAECHE": {
      const ohne = einheiten.filter((e) => e.flaecheHundertstel === null);
      if (ohne.length > 0) return { ok: false, fehler: `Wohnfläche fehlt: ${ohne.map((e) => e.bezeichnung).join(", ")}` };
      return { ok: true, gewichte: einheiten.map((e) => e.flaecheHundertstel!), hinweise: [] };
    }
    case "EINHEITEN":
      return { ok: true, gewichte: einheiten.map(() => 1), hinweise: [] };
    case "MITEIGENTUM": {
      const brueche = einheiten.map((e) => leseMiteigentum(e.miteigentumsanteil));
      const ohne = einheiten.filter((_, i) => !brueche[i]);
      if (ohne.length > 0) return { ok: false, fehler: `Miteigentumsanteil fehlt: ${ohne.map((e) => e.bezeichnung).join(", ")}` };
      const nenner = brueche.reduce((k, b) => (k / ggt(k, b!.nenner)) * b!.nenner, 1);
      if (!Number.isSafeInteger(nenner)) return { ok: false, fehler: "Miteigentumsanteile lassen sich nicht vergleichen" };
      return { ok: true, gewichte: brueche.map((b) => (b!.zaehler * nenner) / b!.nenner), hinweise: [] };
    }
    case "PERSONEN": {
      const ohne = einheiten.flatMap((e) => e.perioden.filter((x) => x.art === "MIETE" && x.personen === null).map(() => e.bezeichnung));
      const hinweise = ohne.length > 0 ? [`Personenzahl fehlt (mit 1 gerechnet): ${[...new Set(ohne)].join(", ")}`] : [];
      return { ok: true, gewichte: einheiten.map((e) => e.perioden.reduce((s, x) => s + personenGewicht(x), 0)), hinweise };
    }
    case "VERBRAUCH": {
      const arten = p.zaehlerArt ? [p.zaehlerArt] : zaehlerArtenFuer(p.kostenart, p.bezeichnung);
      const gewichte: number[] = [];
      const mengen = new Set<string | null>();
      for (const e of einheiten) {
        const v = verbrauchIm(e.zaehler, arten, zeitraum);
        if (!v.ok) return { ok: false, fehler: `Verbrauch fehlt bei ${e.bezeichnung}: ${v.grund}` };
        gewichte.push(v.verbrauch.tausendstel);
        mengen.add(v.verbrauch.einheit);
      }
      if (mengen.size > 1) return { ok: false, fehler: `Die Zähler der Einheiten messen verschieden (${[...mengen].map((x) => x ?? "ohne Einheit").join(", ")})` };
      if (gewichte.every((g) => g === 0)) return { ok: false, fehler: "Im Zeitraum wurde kein Verbrauch abgelesen" };
      return { ok: true, gewichte, mengenEinheit: [...mengen][0], hinweise: [] };
    }
    case "DIREKT": {
      const betraege = einheiten.map((e) => p.einzelbetraege?.[e.id] ?? null);
      const ohne = einheiten.filter((_, i) => betraege[i] === null);
      if (ohne.length > 0) return { ok: false, fehler: `Betrag je Einheit fehlt: ${ohne.map((e) => e.bezeichnung).join(", ")}` };
      const summe = betraege.reduce<number>((s, b) => s + b!, 0);
      if (summe !== p.betragCent) return { ok: false, fehler: "Die Beträge je Einheit ergeben nicht den Gesamtbetrag" };
      return { ok: true, gewichte: betraege.map((b) => b!), hinweise: [] };
    }
    default:
      return { ok: false, fehler: "Dieser Schlüssel gilt nur in der Abrechnung einer Einheit" };
  }
}

/** Verteilt einen Posten der Hauskosten (Regeln 1–6). */
export function verteileHausposten(p: HausPosten, alle: readonly HausEinheit[], zeitraum: Zeitraum): HausVerteilung {
  if (istHeizOderWarmwasser(p.kostenart) && p.schluessel !== "DIREKT") {
    return {
      ok: false,
      fehler: "Heiz- und Warmwasserkosten verteilt die App für ein Haus nicht selbst. Bitte die Beträge je Einheit aus der Abrechnung des Messdienstes eintragen (Schlüssel „direkt“).",
      hinweise: [],
    };
  }
  const einheiten = beteiligte(p, alle);
  if (einheiten.length === 0) return { ok: false, fehler: "Keine beteiligten Einheiten", hinweise: [] };
  const s1 = ersteStufe(p, einheiten, zeitraum);
  if (!s1.ok) return { ok: false, fehler: s1.fehler, hinweise: [] };
  // Bei DIREKT sind die Gewichte die Beträge selbst; teileNachGewichten liefert sie unverändert.
  const jeEinheit = teileNachGewichten(p.betragCent, s1.gewichte);
  const summe = s1.gewichte.reduce((s, g) => s + g, 0);
  const zeilen: HausZeile[] = [];
  einheiten.forEach((e, i) => {
    const anteil = { zaehler: s1.gewichte[i], nenner: summe };
    const angaben = { einheitBetragCent: jeEinheit[i], mengenEinheit: s1.mengenEinheit ?? null };
    if (p.schluessel === "PERSONEN") {
      const g = e.perioden.map(personenGewicht);
      const betraege = teileNachGewichten(jeEinheit[i], g);
      const gs = g.reduce((s, x) => s + x, 0);
      e.perioden.forEach((per, j) =>
        zeilen.push({ einheitId: e.id, periode: per, betragCent: betraege[j], anteil, zeit: { zaehler: g[j], nenner: gs }, aufteilung: "TAGE", ...angaben, zeitEinheit: null, vermerk: null }),
      );
      return;
    }
    const zaehlerArten = p.schluessel === "VERBRAUCH" && p.zaehlerArt ? [p.zaehlerArt] : undefined;
    const art = p.schluessel === "VERBRAUCH" ? "ZAEHLER" : null;
    const a = teileAufZeitraeume(jeEinheit[i], e.perioden, art, { zeitraum, kostenart: p.kostenart, bezeichnung: p.bezeichnung, zaehler: e.zaehler, zaehlerArten });
    for (const t of a.teile) {
      zeilen.push({ einheitId: e.id, periode: t.periode, betragCent: t.betragCent, anteil, zeit: t.zeit, aufteilung: a.art, ...angaben, zeitEinheit: a.einheit ?? null, vermerk: a.vermerk });
    }
  });
  return { ok: true, zeilen, hinweise: s1.hinweise };
}
