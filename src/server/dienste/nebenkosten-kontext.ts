// Laden für die Nebenkostenabrechnung (Paket „nebenkosten“): Einheit, Wohnobjekt, Zeiträume, Zähler, Hauskosten und
// Kostenquellen in wenigen gesammelten Abfragen. Nur innerhalb der Dienste aufrufen; Rechte prüft der Aufrufer.

import { abrechnungsFrist, vorauszahlungVorgabe, type VorauszahlungsLage } from "@/lib/nebenkosten/ergebnis";
import { kostenartAusBuchung, NICHT_UMLAGEFAEHIGE_KATEGORIEN } from "@/lib/nebenkosten/kostenarten";
import { istFesteAbrechnung } from "@/lib/abrechnung-sperre";
import { bindendeMietzeit } from "@/lib/buchung-sperre";
import { flaecheHundertstel } from "@/lib/nebenkosten/schluessel";
import type { ZaehlerMitStaenden } from "@/lib/nebenkosten/verbrauch";
import { perioden, schnitt, type Periode, type Zeitraum } from "@/lib/nebenkosten/zeit";
import { BRIEF_MIETER_AUSWAHL } from "@/lib/schreiben/anrede";
import { kalenderjahr, vorauszahlungenVorschlag } from "@/lib/abrechnung";
import { heute } from "@/lib/datum";
import { co2AngabenFraglich, co2Fund, type Co2Fund, type Co2PflichtEingabe } from "@/lib/nebenkosten/pflichtangaben";
import { verteileHausposten, type HausEinheit, type HausPosten } from "@/lib/nebenkosten/haus";
import type { Umlageschluessel } from "@/lib/nebenkosten/schluessel";
import { NichtGefundenFehler } from "@/server/access/fehler";
import type { db, Tx } from "@/server/db";
import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";

type Client = Tx | typeof db;

/** Fall der Abrechnung (Entscheidung des Eigentümers: vier Fälle; Stellplätze laufen im jeweiligen Fall mit). */
export type Fall = "WEG" | "EINZELN" | "MEHRPARTEIEN";

export const FALL_TEXT: Record<Fall, string> = {
  WEG: "Eigentumswohnung in einer WEG: Grundlage ist die Einzelabrechnung der Hausverwaltung",
  EINZELN: "Einzeln vermietete Einheit: Kosten aus den eigenen Buchungen",
  MEHRPARTEIEN: "Mehrparteienhaus im Alleineigentum: Kosten des Hauses aus den Hauskosten",
};

export function fallVon(weg: boolean, anzahlEinheiten: number): Fall {
  if (weg) return "WEG";
  return anzahlEinheiten <= 1 ? "EINZELN" : "MEHRPARTEIEN";
}

const ZAEHLER_AUSWAHL = {
  id: true,
  art: true,
  nummer: true,
  einheit: true,
  eingebautAm: true,
  ausgebautAm: true,
  staende: { select: { datum: true, stand: true }, orderBy: { datum: "asc" as const } },
} as const;

export async function zaehlerDerEinheiten(client: Client, wohnungIds: readonly string[]): Promise<Map<string, ZaehlerMitStaenden[]>> {
  const liste = await client.zaehler.findMany({ where: { wohnungId: { in: [...wohnungIds] } }, select: { ...ZAEHLER_AUSWAHL, wohnungId: true } });
  const aus = new Map<string, ZaehlerMitStaenden[]>();
  for (const z of liste) {
    const l = aus.get(z.wohnungId!) ?? [];
    l.push({ ...z, art: z.art, staende: z.staende.map((s) => ({ datum: s.datum, stand: s.stand.toString() })) });
    aus.set(z.wohnungId!, l);
  }
  return aus;
}

/**
 * Zeitraum der Kosten (Abrechnungsperiode), auf den sich Beträge und Zeitanteile beziehen: der Zeitraum der Grundlage
 * (Hausgeldabrechnung), sonst der der Hauskosten, sonst das Kalenderjahr der Abrechnung, wenn ihr Zeitraum darin liegt,
 * sonst ihr eigener Zeitraum. Der Zeitraum der Abrechnung selbst ist die Mietzeit darin (Agent: so bleibt die Regel
 * „keine Selbstnutzung im Zeitraum“ bestehen, und die Frist rechnet ab dem Ende der Abrechnungsperiode).
 */
export function kostenzeitraum(
  a: { jahr: number; zeitraumVon: Date; zeitraumBis: Date },
  grundlage: { zeitraumVon: Date; zeitraumBis: Date } | null,
  hauskosten: { zeitraumVon: Date; zeitraumBis: Date } | null,
): Zeitraum {
  if (grundlage) return { von: grundlage.zeitraumVon, bis: grundlage.zeitraumBis };
  if (hauskosten) return { von: hauskosten.zeitraumVon, bis: hauskosten.zeitraumBis };
  const jahr = kalenderjahr(a.jahr);
  if (a.zeitraumVon.getTime() >= jahr.von.getTime() && a.zeitraumBis.getTime() <= jahr.bis.getTime()) return jahr;
  return { von: a.zeitraumVon, bis: a.zeitraumBis };
}

/** Abrechnung samt allem, was Verteilung, Vorauszahlungen und Hinweise brauchen. */
export async function ladeNebenkostenKontext(client: Client, abrechnungId: string, stichtag: Date = heute()) {
  // Nacheinander und je Abfrage höchstens eine Relation: In einer Transaktion teilen sich die Abfragen eine Verbindung,
  // und Prisma lädt Geschwister-Relationen sonst parallel darüber (Warnung von pg, ab pg 9 ein Fehler).
  const kopf = await client.abrechnung.findUnique({ where: { id: abrechnungId }, include: { posten: { orderBy: [{ reihenfolge: "asc" }, { erstelltAm: "asc" }] } } });
  const grundlage = kopf?.grundlageId
    ? await client.abrechnung.findUnique({
        where: { id: kopf.grundlageId },
        select: { id: true, jahr: true, zeitraumVon: true, zeitraumBis: true, posten: { orderBy: [{ reihenfolge: "asc" }, { erstelltAm: "asc" }] } },
      })
    : null;
  const mvKopf = kopf?.mietverhaeltnisId ? await client.mietverhaeltnis.findUnique({ where: { id: kopf.mietverhaeltnisId } }) : null;
  const mietverhaeltnis = mvKopf
    ? {
        ...mvKopf,
        mieter: await client.mieter.findMany({ where: { mietverhaeltnisId: mvKopf.id }, select: BRIEF_MIETER_AUSWAHL, orderBy: MIETER_REIHENFOLGE }),
        mietstufen: await client.mietstufe.findMany({
          where: { mietverhaeltnisId: mvKopf.id },
          select: { id: true, gueltigAb: true, kaltmieteCent: true, nebenkostenVorauszahlungCent: true, grund: true },
        }),
        mietkontoAnpassungen: await client.mietkontoAnpassung.findMany({ where: { mietverhaeltnisId: mvKopf.id }, select: { monat: true, nebenkostenVorauszahlungCent: true } }),
      }
    : null;
  const wKopf = kopf ? await client.wohnung.findUnique({ where: { id: kopf.wohnungId } }) : null;
  const wohnobjekt = wKopf
    ? await client.wohnobjekt.findUnique({ where: { id: wKopf.wohnobjektId }, select: { id: true, name: true, strasse: true, plz: true, ort: true, weg: true, fernablesbar: true, verbrauchsinfo: true } })
    : null;
  const wohnung =
    wKopf && wohnobjekt
      ? {
          ...wKopf,
          wohnobjekt: { ...wohnobjekt, _count: { wohnungen: await client.wohnung.count({ where: { wohnobjektId: wohnobjekt.id } }) } },
          mietverhaeltnisse: await client.mietverhaeltnis.findMany({
            where: { wohnungId: wKopf.id },
            select: { id: true, beginn: true, ende: true, personen: true, mieter: { select: { name: true }, orderBy: MIETER_REIHENFOLGE } },
          }),
          selbstnutzungen: await client.selbstnutzung.findMany({ where: { wohnungId: wKopf.id }, select: { id: true, beginn: true, ende: true } }),
        }
      : null;
  const a = kopf && wohnung ? { ...kopf, grundlage, mietverhaeltnis, wohnung } : null;
  if (!a) throw new NichtGefundenFehler("Diese Abrechnung gibt es nicht.");
  const zeitraum: Zeitraum = { von: a.zeitraumVon, bis: a.zeitraumBis };
  const fall = fallVon(a.wohnung.wohnobjekt.weg, a.wohnung.wohnobjekt._count.wohnungen);
  const hauskosten =
    fall === "MEHRPARTEIEN"
      ? await client.hauskosten.findUnique({
          where: { wohnobjektId_jahr: { wohnobjektId: a.wohnung.wohnobjekt.id, jahr: a.jahr } },
          select: { id: true, jahr: true, version: true, zeitraumVon: true, zeitraumBis: true },
        })
      : null;
  const kosten = kostenzeitraum(a, a.grundlage, hauskosten);
  const zeitraeume = perioden(kosten, a.wohnung.mietverhaeltnisse, a.wohnung.selbstnutzungen);
  const zaehler = (await zaehlerDerEinheiten(client, [a.wohnungId])).get(a.wohnungId) ?? [];
  const mv = a.mietverhaeltnis;
  const mietzeit = mv ? schnitt(zeitraum, mv) : null;
  // Paket „kaution2“: Für eine versendete Abrechnung zählen die Zahlungen der Mietzeit, wie sie beim Versand galt.
  const zahlZeit = mv && istFesteAbrechnung(a) ? bindendeMietzeit(a, mv) : mietzeit;

  let vorauszahlung: (VorauszahlungsLage & ReturnType<typeof vorauszahlungVorgabe> & { vorauszahlungsBuchungen: number }) | null = null;
  if (mv && zahlZeit) {
    // Nacheinander: in einer Transaktion teilen sich die Abfragen eine Verbindung.
    const gezahlt = await client.buchung.aggregate({
        where: { mietverhaeltnisId: mv.id, art: "EINNAHME", kategorie: "NEBENKOSTEN_VORAUSZAHLUNG", datum: { gte: zahlZeit.von, lte: zahlZeit.bis } },
        _sum: { betragCent: true },
      });
    const zahlungen = await client.buchung.count({
        where: { mietverhaeltnisId: mv.id, art: "EINNAHME", kategorie: { in: ["MIETE", "NEBENKOSTEN_VORAUSZAHLUNG"] }, datum: { gte: zahlZeit.von, lte: zahlZeit.bis } },
      });
    const lage: VorauszahlungsLage = {
      sollCent: vorauszahlungenVorschlag(mv, zeitraum),
      gezahltCent: gezahlt._sum.betragCent ?? 0,
      kontoAb: mv.kontoAb,
      mietzeitVon: zahlZeit.von,
      zahlungen,
    };
    // Paket „schreiben“: für die Anzeige nur die Buchungen „Nebenkosten-Vorauszahlung“ (eine Mietzahlung ergibt zwei Buchungen).
    const vorauszahlungsBuchungen = await client.buchung.count({
      where: { mietverhaeltnisId: mv.id, art: "EINNAHME", kategorie: "NEBENKOSTEN_VORAUSZAHLUNG", datum: { gte: zahlZeit.von, lte: zahlZeit.bis } },
    });
    vorauszahlung = { ...lage, ...vorauszahlungVorgabe(lage), vorauszahlungsBuchungen };
  }
  return {
    a,
    zeitraum,
    kostenzeitraum: kosten,
    hauskosten,
    fall,
    zeitraeume,
    zaehler,
    // Versendet bzw. erledigt: die Mietzeit beim Versand (Paket „kaution2“) – auch ein neu erzeugtes Schreiben nennt sie
    mietzeit: zahlZeit && { von: zahlZeit.von, bis: zahlZeit.bis },
    vorauszahlung,
    personen: a.personen ?? mv?.personen ?? null,
    frist: abrechnungsFrist(kosten.bis, stichtag),
  };
}

export type NebenkostenKontext = Awaited<ReturnType<typeof ladeNebenkostenKontext>>;

type Co2Abrechnung = Omit<Co2PflichtEingabe, "co2AnteilVermieterProzent"> & { co2AnteilVermieterProzent: { toString(): string } | null };
const co2Eingabe = (a: Co2Abrechnung): Co2PflichtEingabe => ({ ...a, co2AnteilVermieterProzent: a.co2AnteilVermieterProzent?.toString() ?? null });

/** Paket „co2angaben“: fehlende CO2-Angaben an den Heizkosten; maßgeblich ist der Zeitraum der Kosten. */
export function co2FundZu(k: Pick<NebenkostenKontext, "a" | "kostenzeitraum">): Co2Fund | null {
  return co2Fund(co2Eingabe(k.a), k.kostenzeitraum.von);
}

/** Wie `co2FundZu` für eine schon geladene Abrechnung; lädt nur nach, wenn Heizkosten ohne CO2-Angaben darin stehen. */
export async function ladeCo2Fund(client: Client, a: Co2Abrechnung & { id: string }): Promise<Co2Fund | null> {
  return co2AngabenFraglich(co2Eingabe(a)) ? co2FundZu(await ladeNebenkostenKontext(client, a.id)) : null;
}

/** Ausgabe-Buchungen des Zeitraums, die als Betriebskosten in Frage kommen (Regel 3 in `kostenarten.ts`). */
export async function kostenBuchungen(client: Client, orte: { wohnungId?: string; wohnobjektId?: string }, zeitraum: Zeitraum) {
  const oder = [
    ...(orte.wohnungId ? [{ wohnungId: orte.wohnungId }] : []),
    ...(orte.wohnobjektId ? [{ wohnobjektId: orte.wohnobjektId }] : []),
  ];
  if (oder.length === 0) return [];
  const liste = await client.buchung.findMany({
    where: {
      OR: oder,
      art: "AUSGABE",
      kategorie: { notIn: [...NICHT_UMLAGEFAEHIGE_KATEGORIEN] },
      datum: { gte: zeitraum.von, lte: zeitraum.bis },
    },
    select: { id: true, kategorie: true, betragCent: true, datum: true, beschreibung: true, wohnungId: true, wohnobjektId: true, steuerermaessigung: true, lohnanteilCent: true },
    orderBy: [{ datum: "asc" }, { id: "asc" }],
  });
  return liste.map((b) => ({ ...b, kostenart: kostenartAusBuchung(b) }));
}

// ---------------------------------------------------------------------------------------------------------------
// Hauskosten (Fall Mehrparteienhaus)
// ---------------------------------------------------------------------------------------------------------------

/** Einheiten des Hauses mit Zeiträumen, Personen und Zählern für `verteileHausposten`. */
export async function hausEinheiten(client: Client, wohnobjektId: string, zeitraum: Zeitraum): Promise<HausEinheit[]> {
  const wohnungen = await client.wohnung.findMany({
    where: { wohnobjektId },
    select: {
      id: true,
      bezeichnung: true,
      art: true,
      wohnflaecheQm: true,
      miteigentumsanteil: true,
      mietverhaeltnisse: { select: { id: true, beginn: true, ende: true, personen: true } },
      selbstnutzungen: { select: { id: true, beginn: true, ende: true } },
    },
    orderBy: [{ bezeichnung: "asc" }, { id: "asc" }],
  });
  const zaehler = await zaehlerDerEinheiten(client, wohnungen.map((w) => w.id));
  return wohnungen.map((w) => ({
    id: w.id,
    bezeichnung: w.bezeichnung,
    art: w.art,
    flaecheHundertstel: flaecheHundertstel(w.wohnflaecheQm),
    miteigentumsanteil: w.miteigentumsanteil,
    zaehler: zaehler.get(w.id) ?? [],
    perioden: perioden(zeitraum, w.mietverhaeltnisse, w.selbstnutzungen).map((p: Periode) => ({
      ...p,
      personen: w.mietverhaeltnisse.find((m) => m.id === p.mietverhaeltnisId)?.personen ?? null,
    })),
  }));
}

export function hauspostenAus(p: {
  id: string;
  kostenart: number;
  bezeichnung: string;
  betragCent: number;
  umlageschluessel: string;
  zaehlerArt: string | null;
  einzelbetraege: unknown;
  einheitIds: string[];
}): HausPosten {
  const einzel = p.einzelbetraege && typeof p.einzelbetraege === "object" ? (p.einzelbetraege as Record<string, number>) : null;
  return {
    id: p.id,
    kostenart: p.kostenart,
    bezeichnung: p.bezeichnung,
    betragCent: p.betragCent,
    schluessel: p.umlageschluessel as Umlageschluessel,
    zaehlerArt: p.zaehlerArt,
    einzelbetraege: einzel,
    einheitIds: p.einheitIds,
  };
}

/** Hauskosten mit Posten, Einheiten und der Verteilung je Posten (ohne Rechte; der Aufrufer prüft). */
export async function ladeHausverteilung(client: Client, hauskostenId: string) {
  const h = await client.hauskosten.findUnique({
    where: { id: hauskostenId },
    include: {
      posten: { orderBy: [{ reihenfolge: "asc" }, { erstelltAm: "asc" }] },
      wohnobjekt: { select: { id: true, name: true, weg: true } },
    },
  });
  if (!h) throw new NichtGefundenFehler("Diese Hauskosten gibt es nicht.");
  const zeitraum = { von: h.zeitraumVon, bis: h.zeitraumBis };
  const einheiten = await hausEinheiten(client, h.wohnobjektId, zeitraum);
  const verteilung = new Map(h.posten.map((p) => [p.id, verteileHausposten(hauspostenAus(p), einheiten, zeitraum)]));
  return { h, zeitraum, einheiten, verteilung };
}
