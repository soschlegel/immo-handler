// Was die Nebenkostenabrechnung aus ihren Kostenquellen enthalten müsste (Paket „nebenkosten“): Posten aus der
// Grundlage (Hausgeldabrechnung), aus Buchungen, aus den Hauskosten und eigene Posten mit Angaben – je Posten der
// Teil des Mietverhältnisses. Grundlage für „Verteilung aktualisieren“ und die Meldung „weicht ab“. Nur innerhalb der
// Dienste; Rechte prüft der Aufrufer.

import { bruchAus } from "@/lib/nebenkosten/aufstellung";
import { kostenartAusText, type Aufteilung } from "@/lib/nebenkosten/kostenarten";
import type { HausVerteilung } from "@/lib/nebenkosten/haus";
import { postenFuerMieter, type Kostenquelle, type MieterPosten } from "@/lib/nebenkosten/posten";
import { mengenBruch, SCHLUESSEL_TEXT, type Umlageschluessel } from "@/lib/nebenkosten/schluessel";
import { anteilCent } from "@/lib/nebenkosten/teilen";
import { gewuenschteAufteilung } from "@/lib/nebenkosten/verteilung";
import { KATEGORIE_BEZEICHNUNG, type BuchungsKategorie } from "@/lib/finanzen";
import type { db, Tx } from "@/server/db";
import { ladeHausverteilung, type NebenkostenKontext } from "./nebenkosten-kontext";

type Client = Tx | typeof db;

export interface Herkunft {
  grundlagePostenId?: string | null;
  buchungId?: string | null;
  hauskostenpostenId?: string | null;
}

export interface GeplanterPosten {
  /** vorhandener Posten (null = neu) */
  postenId: string | null;
  daten: MieterPosten & Herkunft & { steuerermaessigung?: "HAUSHALTSNAHE_DIENSTLEISTUNG" | "HANDWERKERLEISTUNG" | null; lohnanteilCent?: number | null };
  /** heutiger Betrag des vorhandenen Postens */
  bisherCent: number | null;
}

/** Prisma-Daten eines Postens aus dem Plan (Decimal-Felder als Zahlen). */
export function postenZuDaten(d: GeplanterPosten["daten"]) {
  return {
    bezeichnung: d.bezeichnung,
    betragCent: d.betragCent,
    umlagefaehig: true,
    schluessel: d.schluessel,
    kostenart: d.kostenart,
    umlageschluessel: d.umlageschluessel,
    gesamtbetragCent: d.gesamtbetragCent,
    anteilZaehler: d.anteil.zaehler,
    anteilNenner: d.anteil.nenner,
    aufteilung: d.aufteilung,
    zeitZaehler: d.zeit.zaehler,
    zeitNenner: d.zeit.nenner,
    aufteilungVermerk: d.aufteilungVermerk,
    einheitBetragCent: d.einheitBetragCent,
    mengenEinheit: d.mengenEinheit,
    zeitEinheit: d.zeitEinheit,
    ...(d.grundlagePostenId !== undefined ? { grundlagePostenId: d.grundlagePostenId } : {}),
    ...(d.buchungId !== undefined ? { buchungId: d.buchungId } : {}),
    ...(d.hauskostenpostenId !== undefined ? { hauskostenpostenId: d.hauskostenpostenId } : {}),
    ...(d.steuerermaessigung !== undefined ? { steuerermaessigung: d.steuerermaessigung, lohnanteilCent: d.lohnanteilCent ?? null } : {}),
  };
}

type GrundlagePosten = NonNullable<NebenkostenKontext["a"]["grundlage"]>["posten"][number];

/** Kostenquelle aus einem Posten der Hausgeldabrechnung (Schlüssel des Postens, sonst „laut Abrechnung der Hausverwaltung“). */
export function grundlageQuelle(p: GrundlagePosten): Kostenquelle {
  return {
    bezeichnung: p.bezeichnung,
    kostenart: p.kostenart ?? kostenartAusText(p.bezeichnung),
    betragEinheitCent: p.betragCent,
    gesamtbetragCent: p.gesamtbetragCent ?? null,
    anteil: bruchAus(p.anteilZaehler, p.anteilNenner),
    mengenEinheit: p.mengenEinheit,
    umlageschluessel: p.umlageschluessel && bruchAus(p.anteilZaehler, p.anteilNenner) ? p.umlageschluessel : "HAUSVERWALTUNG",
    aufteilung: null,
  };
}

export interface BuchungFuerQuelle {
  id: string;
  kategorie: string;
  betragCent: number;
  beschreibung: string | null;
}

export function buchungsBezeichnung(b: BuchungFuerQuelle): string {
  return b.beschreibung?.trim() || KATEGORIE_BEZEICHNUNG[b.kategorie as BuchungsKategorie] || b.kategorie;
}

/** Kostenquelle aus einer Ausgabe-Buchung (Betrag der Einheit, direkt zugeordnet). */
export function buchungQuelle(b: BuchungFuerQuelle, kostenart: number | null, bezeichnung?: string): Kostenquelle {
  return {
    bezeichnung: bezeichnung ?? buchungsBezeichnung(b),
    kostenart,
    betragEinheitCent: b.betragCent,
    gesamtbetragCent: null,
    anteil: null,
    umlageschluessel: "DIREKT",
    aufteilung: null,
  };
}

/** Posten des Mietverhältnisses aus einer Zeile der Hausverteilung. */
export function hausPosten(
  hp: { id: string; bezeichnung: string; kostenart: number; betragCent: number; umlageschluessel: string; steuerermaessigung: GeplanterPosten["daten"]["steuerermaessigung"]; lohnanteilCent: number | null },
  v: HausVerteilung | undefined,
  wohnungId: string,
  mietverhaeltnisId: string,
): GeplanterPosten["daten"] | null {
  if (!v?.ok) return null;
  const z = v.zeilen.find((x) => x.einheitId === wohnungId && x.periode.mietverhaeltnisId === mietverhaeltnisId);
  if (!z) return null;
  const schluessel = hp.umlageschluessel as Umlageschluessel;
  // § 35a: Lohnanteil des Mieters im selben Verhältnis wie der Betrag (Anzeige in der Anlage des Schreibens).
  const lohn = hp.lohnanteilCent !== null && hp.betragCent > 0 ? anteilCent(hp.lohnanteilCent, z.betragCent, hp.betragCent) : null;
  return {
    bezeichnung: hp.bezeichnung,
    betragCent: z.betragCent,
    umlagefaehig: true,
    schluessel: SCHLUESSEL_TEXT[schluessel],
    kostenart: hp.kostenart,
    umlageschluessel: schluessel,
    gesamtbetragCent: hp.betragCent,
    // gespeichert in natürlichen Mengen (m², m³ …), wie bei allen anderen Posten
    anteil: mengenBruch(schluessel, z.anteil),
    aufteilung: z.aufteilung,
    einheitBetragCent: z.einheitBetragCent,
    mengenEinheit: z.mengenEinheit,
    zeit: z.zeit,
    zeitEinheit: z.zeitEinheit,
    aufteilungVermerk: z.vermerk,
    hauskostenpostenId: hp.id,
    steuerermaessigung: hp.steuerermaessigung,
    lohnanteilCent: hp.steuerermaessigung ? lohn : null,
  };
}

/**
 * Gewollte Aufteilung eines gespeicherten Postens. Der Ersatz ohne Zählerstände ist keine Wahl: Sind die Stände inzwischen da
 * (Übergabeprotokoll, Ablesung), rechnet „Verteilung aktualisieren“ nach Zählern (`gewuenschteAufteilung`).
 */
const gewollt = (p: { aufteilung: string | null; aufteilungVermerk: string | null; kostenart: number | null; bezeichnung: string }) =>
  gewuenschteAufteilung({ ...p, aufteilung: p.aufteilung as Aufteilung | null });

/** Teil des Mietverhältnisses an einer Kostenquelle im Kontext der Abrechnung. */
export function mieterTeil(k: NebenkostenKontext, q: Kostenquelle): MieterPosten | null {
  if (!k.a.mietverhaeltnisId) return null;
  return postenFuerMieter(q, k.zeitraeume, k.a.mietverhaeltnisId, { zeitraum: k.kostenzeitraum, kostenart: q.kostenart, zaehler: k.zaehler });
}

/**
 * Plan für „Verteilung aktualisieren“: je vorhandenem Posten mit Herkunft oder Angaben der neu gerechnete Teil, dazu
 * neue Posten aus den Hauskosten. Posten ohne Angaben (frei, Grundsteuer) bleiben unberührt.
 */
export async function planeVerteilung(client: Client, k: NebenkostenKontext): Promise<GeplanterPosten[]> {
  const mvId = k.a.mietverhaeltnisId;
  if (!mvId) return [];
  const plan: GeplanterPosten[] = [];
  const buchungIds = k.a.posten.map((p) => p.buchungId).filter((x): x is string => !!x);
  const buchungen = buchungIds.length
    ? new Map((await client.buchung.findMany({ where: { id: { in: buchungIds } }, select: { id: true, kategorie: true, betragCent: true, beschreibung: true } })).map((b) => [b.id, b]))
    : new Map<string, BuchungFuerQuelle>();
  const haus = k.hauskosten ? await ladeHausverteilung(client, k.hauskosten.id) : null;
  const grundlage = new Map((k.a.grundlage?.posten ?? []).map((p) => [p.id, p]));

  for (const p of k.a.posten) {
    let neu: GeplanterPosten["daten"] | null = null;
    if (p.hauskostenpostenId && haus) {
      const hp = haus.h.posten.find((x) => x.id === p.hauskostenpostenId);
      neu = hp ? hausPosten(hp, haus.verteilung.get(hp.id), k.a.wohnungId, mvId) : null;
      if (!neu) continue;
    } else if (p.grundlagePostenId) {
      const g = grundlage.get(p.grundlagePostenId);
      if (!g) continue;
      const t = mieterTeil(k, { ...grundlageQuelle(g), kostenart: p.kostenart ?? grundlageQuelle(g).kostenart, aufteilung: gewollt(p), bezeichnung: p.bezeichnung });
      if (!t) continue;
      neu = { ...t, grundlagePostenId: g.id };
    } else if (p.buchungId) {
      const b = buchungen.get(p.buchungId);
      if (!b) continue;
      const t = mieterTeil(k, { ...buchungQuelle(b, p.kostenart, p.bezeichnung), aufteilung: gewollt(p) });
      if (!t) continue;
      neu = { ...t, buchungId: b.id };
    } else if (p.umlageschluessel && p.gesamtbetragCent !== null && p.anteilZaehler !== null && p.anteilNenner !== null) {
      const anteil = bruchAus(p.anteilZaehler, p.anteilNenner)!;
      const einheit = anteilCent(p.gesamtbetragCent, Math.round(anteil.zaehler * 1000), Math.round(anteil.nenner * 1000));
      const t = mieterTeil(k, {
        bezeichnung: p.bezeichnung,
        kostenart: p.kostenart,
        betragEinheitCent: einheit,
        gesamtbetragCent: p.gesamtbetragCent,
        anteil,
        mengenEinheit: p.mengenEinheit,
        umlageschluessel: p.umlageschluessel,
        aufteilung: gewollt(p),
      });
      if (!t) continue;
      neu = t;
    } else continue;
    plan.push({ postenId: p.id, daten: neu, bisherCent: p.betragCent });
  }

  if (haus) {
    const vorhanden = new Set(k.a.posten.map((p) => p.hauskostenpostenId).filter(Boolean));
    for (const hp of haus.h.posten) {
      if (vorhanden.has(hp.id)) continue;
      const neu = hausPosten(hp, haus.verteilung.get(hp.id), k.a.wohnungId, mvId);
      if (neu && neu.betragCent !== 0) plan.push({ postenId: null, daten: neu, bisherCent: null });
    }
  }
  return plan;
}

const geteilt = (zeit: { zaehler: number; nenner: number }) => zeit.zaehler !== zeit.nenner;

/** Abweichungen zwischen gespeichertem Stand und Plan (für „weicht ab“). */
export function abweichungen(k: NebenkostenKontext, plan: readonly GeplanterPosten[]) {
  return plan.filter((x) => {
    if (x.postenId === null) return true;
    const p = k.a.posten.find((y) => y.id === x.postenId)!;
    // Paket „schreiben2“: auch eine andere Art der Aufteilung (z. B. jetzt nach Zählern) bei zufällig gleichem Betrag
    return p.betragCent !== x.daten.betragCent || (geteilt(x.daten.zeit) && p.aufteilung !== null && p.aufteilung !== x.daten.aufteilung) || (p.gesamtbetragCent ?? null) !== x.daten.gesamtbetragCent;
  });
}
