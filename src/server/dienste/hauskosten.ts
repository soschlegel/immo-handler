// Hauskosten am Wohnobjekt je Jahr (Paket „nebenkosten“, Fall Mehrparteienhaus im Alleineigentum): Posten mit
// Kostenart, Betrag des ganzen Hauses und Schlüssel, Herkunft Buchung. Daraus erzeugt die App auf Knopfdruck die
// Nebenkostenabrechnungen aller Mietverhältnisse des Hauses als Entwürfe und aktualisiert Entwürfe; versendete
// Abrechnungen bleiben unverändert und werden nur als „weicht ab“ gemeldet (nie stillschweigend). Pakete „sperre2“ und
// „sperre3“: Beruht eine versendete oder erledigte Abrechnung auf den Hauskosten, sind Jahr, Zeitraum und die darin
// abgerechneten Posten fest; neue und noch nicht abgerechnete Posten bleiben frei (`src/lib/abrechnung-sperre.ts` Regel 3).
//
// Rechte wie andere Einträge am Objekt (`verlangeOrt` mit `wohnobjektId`, Liste über `amObjektBedingung`): bei
// gemischtem Eigentum nur lesend. Löschen nur mit Zusatzrecht über die Web-Sitzung.

import { z } from "zod";
import { kalenderjahr, leseEuroMitVorzeichen } from "@/lib/abrechnung";
import {
  ausgenommeneEinheiten,
  ausgenommeneFeste,
  begruendungFehler,
  beteiligungMeldung,
  festeFelderMeldung,
  geaenderteFestePosten,
  istFesteAbrechnung,
  postenBeteiligung,
  type BeteiligungsEinheit,
} from "@/lib/abrechnung-sperre";
import { formatiereDatum } from "@/lib/datum";
import { leseEuro } from "@/lib/geld";
import { istHeizOderWarmwasser, KOSTENARTEN } from "@/lib/nebenkosten/kostenarten";
import { UMLAGESCHLUESSEL } from "@/lib/nebenkosten/schluessel";
import { stichtagsFunde } from "@/lib/nebenkosten/stichtage";
import { schnitt } from "@/lib/nebenkosten/zeit";
import { ZAEHLER_ARTEN } from "@/lib/zaehler";
import { STEUERERMAESSIGUNGEN } from "@/lib/steuer-report";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { amObjektBedingung, darfAmOrt, ladeSicht, undBereich, verlangeOrt, verlangeZusatzrecht } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";
import { ladeBeteiligung, ladeHauskostenSperre, ladeNachtragHinweis, sperreUndLadeBeteiligung, sperreUndPruefeHauskosten, type HauskostenSperre } from "./abrechnung-fest";
import { blattAbfrage, zaehleFuerBlatt, type Blatt } from "./blatt";
import { istDoppelt, pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { kostenBuchungen, ladeHausverteilung, ladeNebenkostenKontext } from "./nebenkosten-kontext";
import { aktualisiereNebenkosten, erstelleNebenkostenabrechnung } from "./nebenkosten";
import { abweichungen, buchungsBezeichnung, planeVerteilung } from "./nebenkosten-plan";
import { datumOpt, optText } from "./schemata";

const UNBEKANNT = "Diese Hauskosten gibt es nicht.";
const OBJEKT_UNBEKANNT = "Dieses Wohnobjekt gibt es nicht.";
export const MELDUNG_HEIZKOSTEN =
  "Heiz- und Warmwasserkosten verteilt die App für ein Haus nicht selbst. Bitte die Beträge je Einheit aus der Abrechnung des Messdienstes eintragen (Schlüssel „direkt“).";

// ---------------------------------------------------------------------------------------------------------------
// Eingabe
// ---------------------------------------------------------------------------------------------------------------

/** Euro-Text mit Vorzeichen („-12,50“) oder Cent als ganze Zahl → Cent; null, wenn ungültig. */
function centAus(w: string | number): number | null {
  if (typeof w === "number") return Number.isInteger(w) ? w : null;
  return leseEuroMitVorzeichen(w, leseEuro);
}

const euroText = (meldung: string) =>
  z.union([z.string(), z.number()]).transform((w, ctx) => {
    const cent = centAus(w);
    if (cent === null) {
      ctx.addIssue({ code: "custom", message: meldung });
      return z.NEVER;
    }
    return cent;
  });

const hauspostenSchema = z
  .object({
    id: optText(50),
    kostenart: z.coerce.number({ error: "Bitte eine Kostenart wählen." }).int().min(1, "Bitte eine Kostenart wählen.").max(KOSTENARTEN.length, "Bitte eine Kostenart wählen."),
    bezeichnung: z.string({ error: "Bitte eine Bezeichnung angeben." }).trim().min(1, "Bitte eine Bezeichnung angeben.").max(200),
    /** Formular: Euro-Text; REST/MCP: Cent als ganze Zahl (die Schnittstelle rechnet um) */
    betrag: euroText("Bitte einen Betrag wie 1.234,56 angeben."),
    umlageschluessel: z.enum(UMLAGESCHLUESSEL, { error: "Bitte einen Schlüssel wählen." }),
    zaehlerArt: z.union([z.enum(ZAEHLER_ARTEN), z.literal("")]).nullish().transform((w) => w || null),
    /** DIREKT: Betrag je Einheit (Id → Euro-Text bzw. Cent) */
    einzelbetraege: z.record(z.string(), z.union([z.string(), z.number()])).nullish(),
    einheitIds: z.array(z.string().trim().min(1).max(50)).max(500).default([]),
    buchungId: optText(50),
    steuerermaessigung: z.union([z.enum(STEUERERMAESSIGUNGEN), z.literal("")]).nullish().transform((w) => w || null),
    lohnanteil: z.union([z.string(), z.number()]).nullish(),
    /** Paket „nacharbeit3“: warum eine schon abgerechnete Einheit nichts trägt; fehlt die Angabe, bleibt die gespeicherte */
    ausnahmeBegruendung: z
      .string()
      .trim()
      .nullish()
      .superRefine((w, ctx) => {
        const fehler = begruendungFehler(w ?? null);
        if (fehler) ctx.addIssue({ code: "custom", message: fehler });
      }),
  })
  .superRefine((p, ctx) => {
    if (p.umlageschluessel === "HAUSVERWALTUNG" || p.umlageschluessel === "ANTEIL") {
      ctx.addIssue({ code: "custom", path: ["umlageschluessel"], message: "Dieser Schlüssel gilt nur in der Abrechnung einer Einheit." });
    }
    if (istHeizOderWarmwasser(p.kostenart) && p.umlageschluessel !== "DIREKT") {
      ctx.addIssue({ code: "custom", path: ["umlageschluessel"], message: MELDUNG_HEIZKOSTEN });
    }
  });

export const hauskostenSchema = z.object({
  jahr: z.coerce.number({ error: "Bitte ein Jahr wie 2025 angeben." }).int().min(1900, "Bitte ein Jahr wie 2025 angeben.").max(2200, "Bitte ein Jahr wie 2025 angeben."),
  zeitraumVon: datumOpt(),
  zeitraumBis: datumOpt(),
  notiz: optText(2000),
  posten: z.array(hauspostenSchema).max(200, "Höchstens 200 Posten.").default([]),
});

/** Formularzeilen „einzel_<id>“ und „einheit_<id>“ zu `einzelbetraege` und `einheitIds` (REST liefert sie direkt). */
export function hauskostenAusFormular(eingabe: Record<string, unknown>): Record<string, unknown> {
  const posten = Array.isArray(eingabe.posten) ? (eingabe.posten as Record<string, unknown>[]) : [];
  return {
    ...eingabe,
    posten: posten.map((p) => {
      const einzel: Record<string, string> = {};
      const einheiten: string[] = [];
      const rest: Record<string, unknown> = {};
      for (const [k, w] of Object.entries(p)) {
        if (k.startsWith("einzel_")) {
          if (typeof w === "string" && w.trim()) einzel[k.slice(7)] = w;
        } else if (k.startsWith("einheit_")) {
          if (w === "on" || w === "true" || w === "ja") einheiten.push(k.slice(8));
        } else rest[k] = w;
      }
      return { ...rest, ...(Object.keys(einzel).length ? { einzelbetraege: einzel } : {}), ...(einheiten.length ? { einheitIds: einheiten } : {}) };
    }),
  };
}

type HauskostenDaten = z.output<typeof hauskostenSchema>;

async function bereiteVor(tx: Tx, wohnobjektId: string, d: HauskostenDaten) {
  const objekt = await tx.wohnobjekt.findUnique({ where: { id: wohnobjektId }, select: { weg: true, status: true, wohnungen: { select: { id: true } } } });
  if (!objekt) throw new NichtGefundenFehler(OBJEKT_UNBEKANNT);
  if (objekt.weg) throw new RegelFehler("Bei einer WEG ist die Hausgeldabrechnung je Einheit die Grundlage; Hauskosten gibt es für Häuser ohne WEG.");
  if (objekt.status !== "BESTAND") throw new RegelFehler("Kaufkandidaten haben keine Hauskosten.");
  const standard = kalenderjahr(d.jahr);
  const von = d.zeitraumVon ?? standard.von;
  const bis = d.zeitraumBis ?? standard.bis;
  if (bis.getTime() < von.getTime()) throw new EingabeFehler({ zeitraumBis: "Das Ende darf nicht vor dem Beginn liegen." });
  const einheiten = new Set(objekt.wohnungen.map((w) => w.id));
  const buchungIds = d.posten.map((p) => p.buchungId).filter((x): x is string => !!x);
  const buchungen = buchungIds.length
    ? await tx.buchung.findMany({ where: { id: { in: buchungIds } }, select: { id: true, wohnobjektId: true, wohnung: { select: { wohnobjektId: true } } } })
    : [];
  const posten = d.posten.map((p, i) => {
    for (const e of p.einheitIds) if (!einheiten.has(e)) throw new EingabeFehler({ [`posten.${i}.einheitIds`]: "Eine gewählte Einheit gehört nicht zu diesem Wohnobjekt." });
    let einzel: Record<string, number> | null = null;
    if (p.umlageschluessel === "DIREKT") {
      einzel = {};
      for (const [id, w] of Object.entries(p.einzelbetraege ?? {})) {
        if (!einheiten.has(id)) throw new EingabeFehler({ [`posten.${i}.einzelbetraege`]: "Eine Einheit gehört nicht zu diesem Wohnobjekt." });
        const cent = centAus(w);
        if (cent === null) throw new EingabeFehler({ [`posten.${i}.einzelbetraege`]: "Bitte Beträge wie 1.234,56 angeben." });
        einzel[id] = cent;
      }
      const summe = Object.values(einzel).reduce((s, c) => s + c, 0);
      if (summe !== p.betrag) throw new EingabeFehler({ [`posten.${i}.einzelbetraege`]: "Die Beträge je Einheit müssen zusammen den Gesamtbetrag ergeben." });
    }
    if (p.buchungId) {
      const b = buchungen.find((x) => x.id === p.buchungId);
      if (!b || (b.wohnobjektId ?? b.wohnung?.wohnobjektId) !== wohnobjektId) {
        throw new EingabeFehler({ [`posten.${i}.buchungId`]: "Die Buchung gehört nicht zu diesem Wohnobjekt." });
      }
    }
    const lohn = p.lohnanteil === undefined || p.lohnanteil === null || p.lohnanteil === "" ? null : centAus(p.lohnanteil);
    if (p.lohnanteil && lohn === null) throw new EingabeFehler({ [`posten.${i}.lohnanteil`]: "Bitte einen Betrag wie 120 oder 1.234,56 angeben." });
    return {
      id: p.id,
      begruendung: p.ausnahmeBegruendung,
      daten: {
        kostenart: p.kostenart,
        bezeichnung: p.bezeichnung,
        betragCent: p.betrag,
        umlageschluessel: p.umlageschluessel,
        zaehlerArt: p.umlageschluessel === "VERBRAUCH" ? p.zaehlerArt : null,
        einzelbetraege: einzel ?? undefined,
        einheitIds: p.einheitIds,
        buchungId: p.buchungId,
        steuerermaessigung: p.steuerermaessigung,
        lohnanteilCent: p.steuerermaessigung ? lohn : null,
        reihenfolge: i,
      },
    };
  });
  return { felder: { jahr: d.jahr, zeitraumVon: von, zeitraumBis: bis, notiz: d.notiz }, posten };
}

// ---------------------------------------------------------------------------------------------------------------
// Lesen
// ---------------------------------------------------------------------------------------------------------------

export type HauskostenFilter = { wohnobjektId?: string; jahr?: number };

export async function listeHauskosten(akteur: Akteur, filter: HauskostenFilter = {}, blatt?: Blatt) {
  verlangeLesen(akteur);
  const where = undBereich({ wohnobjektId: filter.wohnobjektId, jahr: filter.jahr }, amObjektBedingung(await ladeSicht(akteur)));
  await zaehleFuerBlatt(blatt, () => db.hauskosten.count({ where }));
  return db.hauskosten.findMany({
    where,
    include: { wohnobjekt: { select: { id: true, name: true } }, _count: { select: { posten: true } } },
    orderBy: [{ jahr: "desc" }, { wohnobjekt: { name: "asc" } }, { id: "asc" }],
    ...blattAbfrage(blatt),
  });
}

async function ortVon(id: string) {
  const h = await db.hauskosten.findUnique({ where: { id }, select: { wohnobjektId: true } });
  if (!h) throw new NichtGefundenFehler(UNBEKANNT);
  return h.wohnobjektId;
}

export async function holeHauskosten(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { wohnobjektId: await ortVon(id) }, "lesen", UNBEKANNT);
  const h = await db.hauskosten.findUniqueOrThrow({
    where: { id },
    include: { posten: { orderBy: [{ reihenfolge: "asc" }, { erstelltAm: "asc" }] }, wohnobjekt: { select: { id: true, name: true } } },
  });
  return h;
}

/** Verteilung je Posten mit Leerstand, Abrechnungen je Mietverhältnis (mit „weicht ab“) und Buchungsvorschläge. */
export async function holeHauskostenStand(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const wohnobjektId = await ortVon(id);
  await verlangeOrt(akteur, { wohnobjektId }, "lesen", UNBEKANNT);
  const { h, zeitraum, einheiten, verteilung } = await ladeHausverteilung(db, id);
  const mvs = einheiten.flatMap((e) => e.perioden.filter((p) => p.art === "MIETE").map((p) => ({ einheit: e, mietverhaeltnisId: p.mietverhaeltnisId! })));
  const vorhandene = await db.abrechnung.findMany({
    where: { art: "NEBENKOSTEN", jahr: h.jahr, mietverhaeltnisId: { in: mvs.map((m) => m.mietverhaeltnisId) } },
    select: { id: true, status: true, mietverhaeltnisId: true, ergebnisCent: true, mietverhaeltnis: { select: { mieter: { select: { name: true }, orderBy: MIETER_REIHENFOLGE } } } },
  });
  const mieterNamen = await db.mietverhaeltnis.findMany({
    where: { id: { in: mvs.map((m) => m.mietverhaeltnisId) } },
    select: { id: true, mieter: { select: { name: true }, orderBy: MIETER_REIHENFOLGE } },
  });
  const abrechnungen = await Promise.all(
    mvs.map(async (m) => {
      const a = vorhandene.find((x) => x.mietverhaeltnisId === m.mietverhaeltnisId) ?? null;
      let abweichend = 0;
      if (a) {
        const k = await ladeNebenkostenKontext(db, a.id);
        abweichend = abweichungen(k, await planeVerteilung(db, k)).length;
      }
      return {
        mietverhaeltnisId: m.mietverhaeltnisId,
        einheit: m.einheit.bezeichnung,
        mieter: mieterNamen.find((x) => x.id === m.mietverhaeltnisId)?.mieter.map((x) => x.name) ?? [],
        abrechnung: a ? { id: a.id, status: a.status, ergebnisCent: a.ergebnisCent } : null,
        abweichend,
      };
    }),
  );
  const verknuepft = new Set(h.posten.map((p) => p.buchungId).filter(Boolean));
  const buchungen = (await kostenBuchungen(db, { wohnobjektId }, zeitraum)).filter((b) => !verknuepft.has(b.id));
  const hinweise: string[] = [];
  for (const p of h.posten) {
    const v = verteilung.get(p.id)!;
    if (!v.ok) hinweise.push(`${p.bezeichnung}: ${v.fehler}`);
    else hinweise.push(...v.hinweise.map((x) => `${p.bezeichnung}: ${x}`));
  }
  // Paket „stichtage“: ohne die Posten, die in einer versendeten Abrechnung stecken (die Abrechnung selbst zeigt es)
  const sperre = await ladeHauskostenSperre(db, akteur, h);
  const stichtage = stichtagsFunde(h.posten.filter((p) => !sperre?.posten[p.id]).map((p) => ({ ...p, umlagefaehig: true })), zeitraum);
  for (const f of stichtage) {
    if (f.stand !== "offen") continue;
    hinweise.push(`${f.text} ${f.lage === "darin" ? "Die Aufteilung schlägt die App in den Nebenkostenabrechnungen der Mieter vor." : "Nehmen Sie den Betrag aus den Hauskosten oder bestätigen Sie ihn am Posten."}`);
  }
  return {
    h,
    stichtage,
    // Paket „sperre2“: Grund und Weg, wenn eine versendete Abrechnung darauf beruht
    sperre,
    // Paket „sperre3“: Was ein neuer Posten bewirkt, wenn Abrechnungen des Hauses schon versendet sind
    nachtrag: await ladeNachtragHinweis(db, akteur, h),
    // Paket „kaution2“: Einheiten mit fester Abrechnung im Jahr – sie bleiben an neuen und geänderten Posten beteiligt, wenn
    // keine Begründung für die Ausnahme eingetragen ist (Paket „nacharbeit3“)
    festeEinheiten: (await ladeBeteiligung(db, akteur, h)).filter((e) => e.feste.length > 0).map((e) => e.id),
    zeitraum,
    einheiten: einheiten.map((e) => ({ id: e.id, bezeichnung: e.bezeichnung, art: e.art, flaecheHundertstel: e.flaecheHundertstel, perioden: e.perioden })),
    verteilung: Object.fromEntries([...verteilung.entries()]),
    abrechnungen,
    buchungen: buchungen.map((b) => ({ ...b, bezeichnung: buchungsBezeichnung(b) })),
    hinweise: [...new Set(hinweise)],
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Schreiben
// ---------------------------------------------------------------------------------------------------------------

function doppelt(): EingabeFehler {
  return new EingabeFehler({ jahr: "Für dieses Wohnobjekt gibt es in diesem Jahr schon Hauskosten." });
}

interface AlterPosten {
  id: string;
  umlageschluessel: string;
  einheitIds: string[];
  einzelbetraege: unknown;
  ausnahmeBegruendung: string | null;
}

/**
 * Regel 3, Beteiligung (Pakete „kaution2“ und „nacharbeit3“): Eine schon abgerechnete Einheit bleibt an neuen und geänderten
 * Posten beteiligt, außer mit Begründung. Liefert die Posten mit der zu speichernden Begründung und die neuen oder
 * geänderten Ausnahmen fürs AuditLog.
 */
function pruefeAusnahmen(einheiten: readonly BeteiligungsEinheit[], vorhandene: readonly AlterPosten[], posten: Awaited<ReturnType<typeof bereiteVor>>["posten"]) {
  const alt = new Map(vorhandene.map((p) => [p.id, p]));
  const ausnahmen: { posten: string; einheitIds: string[]; begruendung: string }[] = [];
  const fertig = posten.map((p) => {
    const bisher = p.id ? alt.get(p.id) : undefined;
    const nachher = postenBeteiligung(p.daten);
    const ohne = ausgenommeneEinheiten(einheiten, nachher);
    const angegeben = p.begruendung === undefined ? bisher?.ausnahmeBegruendung : p.begruendung;
    const begruendung = ohne.length > 0 ? angegeben || null : null;
    const [aus] = ausgenommeneFeste(einheiten, bisher && !bisher.ausnahmeBegruendung ? postenBeteiligung(bisher) : null, nachher);
    if (aus && !begruendung) throw new RegelFehler(beteiligungMeldung(p.daten.bezeichnung, aus), "ausnahmeBegruendung");
    const ids = ohne.map((e) => e.id);
    const vorherIds = bisher ? ausgenommeneEinheiten(einheiten, postenBeteiligung(bisher)).map((e) => e.id) : [];
    if (begruendung && (begruendung !== bisher?.ausnahmeBegruendung || ids.join() !== vorherIds.join())) ausnahmen.push({ posten: p.daten.bezeichnung, einheitIds: ids, begruendung });
    return { id: p.id, daten: { ...p.daten, ausnahmeBegruendung: begruendung } };
  });
  return { posten: fertig, audit: ausnahmen.length > 0 ? { ausnahmen } : {} };
}

export async function legeHauskostenAn(akteur: Akteur, wohnobjektId: string, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const d = pruefe(hauskostenSchema, eingabe);
  await verlangeOrt(akteur, { wohnobjektId }, "aendern", OBJEKT_UNBEKANNT);
  try {
    return await db.$transaction(async (tx) => {
      const beteiligung = await sperreUndLadeBeteiligung(tx, akteur, { jahr: d.jahr, wohnobjektId });
      const { felder, posten: roh } = await bereiteVor(tx, wohnobjektId, d);
      const { posten, audit } = pruefeAusnahmen(beteiligung, [], roh);
      const h = await tx.hauskosten.create({ data: { ...felder, wohnobjektId, posten: { create: posten.map((p) => p.daten) } } });
      await auditEintrag(tx, akteur, "anlegen", "Hauskosten", h.id, { wohnobjektId, jahr: h.jahr, posten: posten.length, ...audit });
      return h;
    });
  } catch (fehler) {
    if (istDoppelt(fehler)) throw doppelt();
    throw fehler;
  }
}

/** Pakete „sperre2“ und „sperre3“: Ablehnen, wenn die Eingabe Jahr, Zeitraum oder einen festen Posten ändert (Regel 3). */
async function verlangeFestesUnveraendert(tx: Tx, id: string, sperre: HauskostenSperre, { felder, posten }: Awaited<ReturnType<typeof bereiteVor>>): Promise<void> {
  const alt = await tx.hauskosten.findUnique({ where: { id }, include: { posten: { orderBy: [{ reihenfolge: "asc" }, { erstelltAm: "asc" }] } } });
  if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
  const aus: string[] = [];
  if (alt.jahr !== felder.jahr) aus.push("Jahr");
  if (alt.zeitraumVon.getTime() !== felder.zeitraumVon.getTime() || alt.zeitraumBis.getTime() !== felder.zeitraumBis.getTime()) aus.push("Zeitraum");
  const geaendert = geaenderteFestePosten(
    new Set(Object.keys(sperre.posten)),
    alt.posten.map((p) => ({ id: p.id, bezeichnung: p.bezeichnung, werte: p })),
    posten.map(({ id: postenId, daten: { reihenfolge: _frei, ...werte } }) => {
      void _frei;
      return { id: postenId, bezeichnung: werte.bezeichnung, werte };
    }),
  );
  if (aus.length === 0 && geaendert.length === 1) throw new RegelFehler(sperre.posten[geaendert[0].id!]);
  aus.push(...geaendert.map((p) => `Posten „${p.bezeichnung}“`));
  if (aus.length > 0) throw new RegelFehler(festeFelderMeldung(aus, sperre.meldung));
}

/** Ändert Kopf und Posten (Abgleich per Id: vorhandene ändern, neue anlegen, fehlende entfernen). */
export async function aendereHauskosten(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(hauskostenSchema, eingabe);
  const wohnobjektId = await ortVon(id);
  await verlangeOrt(akteur, { wohnobjektId }, "aendern", UNBEKANNT);
  try {
    return await db.$transaction(async (tx) => {
      const jahr = (await tx.hauskosten.findUnique({ where: { id }, select: { jahr: true } }))?.jahr ?? d.jahr;
      const beteiligung = await sperreUndLadeBeteiligung(tx, akteur, { jahr: d.jahr, wohnobjektId });
      const sperre = await sperreUndPruefeHauskosten(tx, akteur, { id, jahr });
      const neu = await bereiteVor(tx, wohnobjektId, d);
      const { felder } = neu;
      if (sperre) await verlangeFestesUnveraendert(tx, id, sperre, neu);
      const { count } = await tx.hauskosten.updateMany({ where: { id, version }, data: { ...felder, version: { increment: 1 } } });
      await pruefeAktualisiert(count, () => tx.hauskosten.findUnique({ where: { id } }), UNBEKANNT);
      const vorhandene = await tx.hauskostenposten.findMany({ where: { hauskostenId: id }, select: { id: true, umlageschluessel: true, einheitIds: true, einzelbetraege: true, ausnahmeBegruendung: true } });
      const ids = new Set(vorhandene.map((p) => p.id));
      const { posten, audit } = pruefeAusnahmen(beteiligung, vorhandene, neu.posten);
      const behalten = new Set<string>();
      for (const p of posten) {
        if (p.id && (!ids.has(p.id) || behalten.has(p.id))) throw new RegelFehler("Ein Posten gehört nicht zu diesen Hauskosten. Bitte die Seite neu laden.");
        if (p.id) behalten.add(p.id);
      }
      const entfernt = vorhandene.filter((p) => !behalten.has(p.id)).map((p) => p.id);
      if (entfernt.length) await tx.hauskostenposten.deleteMany({ where: { id: { in: entfernt } } });
      for (const p of posten) {
        if (p.id) await tx.hauskostenposten.update({ where: { id: p.id }, data: { ...p.daten, version: { increment: 1 } } });
        else await tx.hauskostenposten.create({ data: { ...p.daten, hauskostenId: id } });
      }
      await auditEintrag(tx, akteur, "aendern", "Hauskosten", id, { jahr: felder.jahr, posten: posten.length, postenEntfernt: entfernt.length, ...audit });
      return tx.hauskosten.findUniqueOrThrow({ where: { id } });
    });
  } catch (fehler) {
    if (istDoppelt(fehler)) throw doppelt();
    throw fehler;
  }
}

export async function loescheHauskosten(akteur: Akteur, id: string) {
  const wohnobjektId = await ortVon(id);
  await verlangeZusatzrecht(akteur, { wohnobjektId }, UNBEKANNT);
  return db.$transaction(async (tx) => {
    const h = await tx.hauskosten.findUnique({ where: { id }, select: { jahr: true, _count: { select: { posten: true } } } });
    if (!h) throw new NichtGefundenFehler(UNBEKANNT);
    const sperre = await sperreUndPruefeHauskosten(tx, akteur, { id, jahr: h.jahr });
    if (sperre) throw new RegelFehler(sperre.meldung);
    await tx.hauskosten.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "Hauskosten", id, { wohnobjektId, jahr: h.jahr, posten: h._count.posten });
    return { wohnobjektId };
  });
}

const buchungsAuswahl = z.object({
  buchungen: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(50),
        an: z.union([z.boolean(), z.string()]).optional(),
        kostenart: z.union([z.number(), z.string()]).optional(),
        umlageschluessel: z.enum(UMLAGESCHLUESSEL).optional(),
      }),
    )
    .max(400)
    .default([]),
});

/**
 * Übernimmt gewählte Ausgabe-Buchungen am Objekt als Posten (Herkunft verknüpft, Schlüssel Vorgabe Wohnfläche).
 * Heiz- und Warmwasserkosten werden abgelehnt (Messdienst, Schlüssel „direkt“ mit Beträgen je Einheit). Legt nur neue
 * Posten an und bleibt deshalb auch möglich, wenn eine Abrechnung schon versendet ist (Paket „sperre3“).
 */
export async function uebernimmHauskostenBuchungen(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(buchungsAuswahl, eingabe);
  const wohnobjektId = await ortVon(id);
  await verlangeOrt(akteur, { wohnobjektId }, "aendern", UNBEKANNT);
  return db.$transaction(async (tx) => {
    const h = await tx.hauskosten.findUniqueOrThrow({ where: { id }, include: { posten: { select: { buchungId: true, reihenfolge: true } } } });
    const { count } = await tx.hauskosten.updateMany({ where: { id, version }, data: { version: { increment: 1 } } });
    await pruefeAktualisiert(count, () => tx.hauskosten.findUnique({ where: { id } }), UNBEKANNT);
    const verknuepft = new Set(h.posten.map((p) => p.buchungId).filter(Boolean));
    const kandidaten = await kostenBuchungen(tx, { wohnobjektId }, { von: h.zeitraumVon, bis: h.zeitraumBis });
    let reihenfolge = Math.max(-1, ...h.posten.map((p) => p.reihenfolge)) + 1;
    const neu: string[] = [];
    for (const [i, x] of d.buchungen.entries()) {
      if (!(x.an === undefined || x.an === true || x.an === "on" || x.an === "true")) continue;
      const b = kandidaten.find((y) => y.id === x.id);
      if (!b || verknuepft.has(b.id)) throw new EingabeFehler({ [`buchungen.${i}.id`]: "Diese Buchung ist nicht (mehr) wählbar. Bitte die Seite neu laden." });
      const kostenart = x.kostenart !== undefined && x.kostenart !== "" ? Number(x.kostenart) : b.kostenart;
      if (!kostenart || !Number.isInteger(kostenart) || kostenart < 1 || kostenart > 17) throw new EingabeFehler({ [`buchungen.${i}.kostenart`]: "Bitte die Kostenart wählen." });
      if (istHeizOderWarmwasser(kostenart)) throw new EingabeFehler({ [`buchungen.${i}.kostenart`]: MELDUNG_HEIZKOSTEN });
      await tx.hauskostenposten.create({
        data: {
          hauskostenId: id,
          kostenart,
          bezeichnung: buchungsBezeichnung(b),
          betragCent: b.betragCent,
          umlageschluessel: x.umlageschluessel ?? "WOHNFLAECHE",
          einheitIds: [],
          buchungId: b.id,
          steuerermaessigung: b.steuerermaessigung,
          lohnanteilCent: b.steuerermaessigung ? b.lohnanteilCent : null,
          reihenfolge: reihenfolge++,
        },
      });
      neu.push(b.id);
    }
    if (neu.length === 0) throw new RegelFehler("Bitte mindestens eine Buchung wählen.");
    await auditEintrag(tx, akteur, "buchungen_uebernehmen", "Hauskosten", id, { buchungen: neu });
    return { uebernommen: neu.length };
  });
}

/**
 * Erzeugt für jedes Mietverhältnis des Hauses im Zeitraum die Nebenkostenabrechnung als Entwurf bzw. aktualisiert
 * Entwürfe (jeweils über die Dienste der Abrechnung, mit deren Rechten). Versendete und erledigte Abrechnungen
 * bleiben unverändert; weichen sie ab, steht es im Ergebnis.
 */
export async function erzeugeAbrechnungenAusHauskosten(akteur: Akteur, id: string) {
  verlangeSchreiben(akteur);
  const wohnobjektId = await ortVon(id);
  await verlangeOrt(akteur, { wohnobjektId }, "aendern", UNBEKANNT);
  const { h, einheiten } = await ladeHausverteilung(db, id);
  const ergebnis = { angelegt: 0, aktualisiert: 0, unveraendert: 0, weichtAb: [] as string[], ohneRecht: [] as string[] };
  for (const e of einheiten) {
    for (const p of e.perioden) {
      if (p.art !== "MIETE" || !schnitt({ von: h.zeitraumVon, bis: h.zeitraumBis }, { beginn: p.von, ende: p.bis })) continue;
      const mvId = p.mietverhaeltnisId!;
      if (!(await darfAmOrt(akteur, { mietverhaeltnisId: mvId }, "aendern"))) {
        ergebnis.ohneRecht.push(e.bezeichnung);
        continue;
      }
      const a = await db.abrechnung.findFirst({ where: { art: "NEBENKOSTEN", mietverhaeltnisId: mvId, jahr: h.jahr }, select: { id: true, status: true, version: true } });
      if (!a) {
        await erstelleNebenkostenabrechnung(akteur, mvId, { jahr: String(h.jahr) });
        ergebnis.angelegt++;
        continue;
      }
      const k = await ladeNebenkostenKontext(db, a.id);
      const abw = abweichungen(k, await planeVerteilung(db, k));
      if (abw.length === 0) ergebnis.unveraendert++;
      else if (istFesteAbrechnung({ art: "NEBENKOSTEN", status: a.status })) ergebnis.weichtAb.push(e.bezeichnung);
      else {
        await aktualisiereNebenkosten(akteur, a.id, a.version);
        ergebnis.aktualisiert++;
      }
    }
  }
  await db.$transaction((tx) => auditEintrag(tx, akteur, "abrechnungen_erzeugen", "Hauskosten", id, { ...ergebnis, zeitraum: `${formatiereDatum(h.zeitraumVon)} – ${formatiereDatum(h.zeitraumBis)}` }));
  return ergebnis;
}
