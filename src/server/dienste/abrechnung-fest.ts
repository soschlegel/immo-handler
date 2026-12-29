// Feste Abrechnungen prüfen und laden (Pakete „sperre2“ und „sperre3“; Regeln in `src/lib/abrechnung-sperre.ts`): eine
// versendete oder erledigte Nebenkostenabrechnung ändert sich nicht mehr, ebenso die Posten der Hauskosten und die
// erfasste Grundsteuer, auf denen sie beruht.
//
// Gleichzeitigkeit: Wer etwas löst oder löscht, nimmt erst Zeilensperren (`FOR UPDATE`) auf die betroffenen
// Abrechnungen und prüft danach. „Versenden“ (Status) ändert dieselbe Zeile und wartet so lange – oder war schneller,
// dann sieht die Prüfung den neuen Status. Reihenfolge überall gleich (kein Deadlock): erst Abrechnungen nach Id, dann die
// Zeile der Quelle (Buchung, Hauskosten-Posten, Grundsteuer).

import { z } from "zod";
import { kalenderjahr } from "@/lib/abrechnung";
import {
  festeFelderMeldung,
  festMeldung,
  geaenderteFesteFelder,
  grundlageMeldung,
  grundsteuerMeldung,
  hauskostenMeldung,
  hauspostenMeldung,
  istFesteAbrechnung,
  nachtragHinweis,
  type BeteiligungsEinheit,
  type FesteAbrechnung,
} from "@/lib/abrechnung-sperre";
import { bindendeAbrechnungBedingung } from "@/lib/buchung-sperre";
import { NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { darfAmOrt, verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import type { Prisma } from "@/generated/prisma/client";
import { MIETER_REIHENFOLGE } from "@/server/mieter-reihenfolge";
import { postenGeaendert } from "./abrechnungs-posten";
import type { AbrechnungDaten } from "./dokument-schemata";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { optText } from "./schemata";

const UNBEKANNT = "Diese Abrechnung gibt es nicht.";

/** 422 mit Grund und Weg, wenn die Abrechnung fest ist (Regeln 1 und 4). */
export function verlangeNichtFest(a: { art: string; status: string }, was: "Ändern" | "Löschen" = "Ändern"): void {
  if (istFesteAbrechnung(a)) throw new RegelFehler(festMeldung(a.status, was));
}

type Fest = FesteAbrechnung & { id: string; href: string | null; wohnungId: string };

/** Feste Abrechnungen zu einer Bedingung; Mieter und Verweis nur im Bereich des Akteurs. */
async function ladeFeste(client: Tx | typeof db, akteur: Akteur, where: Prisma.AbrechnungWhereInput): Promise<Fest[]> {
  const roh = await client.abrechnung.findMany({
    where: { AND: [bindendeAbrechnungBedingung(), where] },
    select: { id: true, jahr: true, status: true, wohnungId: true, mietverhaeltnis: { select: { mieter: { select: { name: true }, orderBy: MIETER_REIHENFOLGE } } } },
    orderBy: [{ jahr: "desc" }, { id: "asc" }],
  });
  const aus: Fest[] = [];
  for (const a of roh) {
    const imBereich = await darfAmOrt(akteur, { wohnungId: a.wohnungId }, "lesen");
    const mieter = a.mietverhaeltnis?.mieter.map((m) => m.name).join(", ");
    aus.push({ id: a.id, jahr: a.jahr, status: a.status, fuer: imBereich && mieter ? mieter : null, href: imBereich ? `/abrechnungen/${a.id}` : null, wohnungId: a.wohnungId });
  }
  return aus;
}

// ---------------------------------------------------------------------------------------------------------------
// Feste Abrechnung ändern: nur die Notiz
// ---------------------------------------------------------------------------------------------------------------

type Gespeichert = NonNullable<Awaited<ReturnType<Tx["abrechnung"]["findUnique"]>>>;

/**
 * „Abrechnung ändern“ an einer festen Abrechnung: jede Abweichung in einem festen Feld → 422 mit den Feldern; sonst
 * wird nur die Notiz gespeichert. Leer gelassene Beträge heißen „neu vorschlagen“ und zählen als Änderung, wenn ein
 * Betrag gespeichert ist.
 */
export async function aendereFesteInTx(tx: Tx, akteur: Akteur, alt: Gespeichert, version: number, d: AbrechnungDaten) {
  const standard = kalenderjahr(d.jahr);
  const felder = geaenderteFesteFelder(
    alt,
    { ...alt, co2AnteilVermieterProzent: alt.co2AnteilVermieterProzent === null ? null : Number(alt.co2AnteilVermieterProzent.toString()), posten: 0 },
    {
      art: d.art,
      jahr: d.jahr,
      zeitraumVon: d.zeitraumVon ?? standard.von,
      zeitraumBis: d.zeitraumBis ?? standard.bis,
      mietverhaeltnisId: d.mietverhaeltnisId,
      grundlageId: d.grundlageId,
      gesamtCent: d.gesamt,
      umlagefaehigCent: d.umlagefaehig,
      nichtUmlagefaehigCent: d.nichtUmlagefaehig,
      vorauszahlungenCent: d.vorauszahlungen,
      vorauszahlungGrundlage: d.vorauszahlungGrundlage,
      personen: d.personen,
      ergebnisCent: d.ergebnis,
      messdienst: d.messdienst,
      co2KostenCent: d.co2Kosten,
      co2AnteilVermieterProzent: d.co2AnteilProzent === null ? null : Number(d.co2AnteilProzent),
      co2AnteilVermieterCent: d.co2Anteil,
      ruecklageZufuehrungCent: d.ruecklageZufuehrung,
      ruecklageEntnahmeCent: d.ruecklageEntnahme,
      ruecklageStandCent: d.ruecklageStand,
      posten: (await postenGeaendert(tx, alt.id, d.posten)) ? 1 : 0,
    },
  );
  if (felder.length > 0) throw new RegelFehler(festeFelderMeldung(felder, festMeldung(alt.status)));
  return speichereNotiz(tx, akteur, alt.id, version, d.notiz);
}

async function speichereNotiz(tx: Tx, akteur: Akteur, id: string, version: number, notiz: string | null) {
  const { count } = await tx.abrechnung.updateMany({ where: { id, version }, data: { notiz, version: { increment: 1 } } });
  await pruefeAktualisiert(count, () => tx.abrechnung.findUnique({ where: { id } }), UNBEKANNT);
  await auditEintrag(tx, akteur, "aendern", "Abrechnung", id, { felder: ["notiz"] });
  return tx.abrechnung.findUniqueOrThrow({ where: { id } });
}

export const notizSchema = z.object({ notiz: optText(2000) });

/** Nur die Notiz (Regel 2: bleibt auch an einer festen Abrechnung frei). Rechte wie beim Ändern. */
export async function setzeAbrechnungsNotiz(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const { notiz } = pruefe(notizSchema, eingabe);
  await verlangeOrt(akteur, { abrechnungId: id }, "aendern", UNBEKANNT);
  return db.$transaction((tx) => speichereNotiz(tx, akteur, id, version, notiz));
}

/** Vor dem Löschen einer Abrechnung: Zeilen sperren, dann prüfen (fest bzw. Grundlage einer festen). */
export async function verlangeAbrechnungLoeschbar(tx: Tx, akteur: Akteur, id: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM "Abrechnung" WHERE id = ${id} OR "grundlageId" = ${id} ORDER BY id FOR UPDATE`;
  const a = await tx.abrechnung.findUnique({ where: { id }, select: { art: true, status: true } });
  if (!a) throw new NichtGefundenFehler(UNBEKANNT);
  verlangeNichtFest(a, "Löschen");
  const darauf = await ladeFeste(tx, akteur, { grundlageId: id });
  if (darauf.length > 0) throw new RegelFehler(grundlageMeldung(darauf));
}

// ---------------------------------------------------------------------------------------------------------------
// Hauskosten (Regel 3)
// ---------------------------------------------------------------------------------------------------------------

export interface HauskostenSperre {
  /** Jahr, Zeitraum und Löschen der ganzen Hauskosten */
  meldung: string;
  /** feste Posten: Id → Grund und Weg; alle anderen sind frei */
  posten: Record<string, string>;
  /** Verweise auf die festen Abrechnungen (nur im Bereich) */
  abrechnungen: { href: string; text: string }[];
}

/** Sperre der Hauskosten (oder null). Den Zugriff auf die Hauskosten prüft der Aufrufer. */
export async function ladeHauskostenSperre(client: Tx | typeof db, akteur: Akteur, hauskosten: { id: string; jahr: number }): Promise<HauskostenSperre | null> {
  const herkunft = await client.abrechnungsposten.findMany({
    where: { hauskostenposten: { hauskostenId: hauskosten.id }, abrechnung: bindendeAbrechnungBedingung() },
    select: { abrechnungId: true, hauskostenposten: { select: { id: true, bezeichnung: true } } },
  });
  if (herkunft.length === 0) return null;
  const feste = await ladeFeste(client, akteur, { id: { in: [...new Set(herkunft.map((p) => p.abrechnungId))] } });
  const posten: Record<string, string> = {};
  for (const { hauskostenposten: hp } of herkunft) {
    if (!hp || posten[hp.id]) continue;
    const darauf = new Set(herkunft.filter((x) => x.hauskostenposten?.id === hp.id).map((x) => x.abrechnungId));
    posten[hp.id] = hauspostenMeldung(hp.bezeichnung, feste.filter((a) => darauf.has(a.id)));
  }
  return {
    meldung: hauskostenMeldung(hauskosten.jahr, feste),
    posten,
    abrechnungen: feste.flatMap((a) => (a.href ? [{ href: a.href, text: a.fuer ? `Abrechnung für ${a.fuer}` : `Abrechnung ${a.jahr}` }] : [])),
  };
}

/**
 * Hinweis an den Hauskosten (Regel 3), wenn Abrechnungen des Hauses in diesem Jahr schon fest sind – auch solche ohne
 * Posten aus den Hauskosten. Stellplätze nur, wenn sie daran beteiligt waren. Den Zugriff prüft der Aufrufer.
 */
export async function ladeNachtragHinweis(client: Tx | typeof db, akteur: Akteur, h: { id: string; jahr: number; wohnobjektId: string }): Promise<string | null> {
  return nachtragHinweis(
    await ladeFeste(client, akteur, {
      jahr: h.jahr,
      wohnung: { wohnobjektId: h.wohnobjektId },
      OR: [{ wohnung: { art: { not: "STELLPLATZ" } } }, { posten: { some: { hauskostenposten: { hauskostenId: h.id } } } }],
    }),
  );
}

/** Paket „kaution2“ (Regel 3, Beteiligung): Einheiten des Hauses mit ihren festen Abrechnungen im Jahr. Zugriff prüft der Aufrufer. */
export async function ladeBeteiligung(client: Tx | typeof db, akteur: Akteur, h: { jahr: number; wohnobjektId: string }): Promise<BeteiligungsEinheit[]> {
  const einheiten = await client.wohnung.findMany({ where: { wohnobjektId: h.wohnobjektId }, select: { id: true, bezeichnung: true, art: true }, orderBy: [{ bezeichnung: "asc" }, { id: "asc" }] });
  const feste = await ladeFeste(client, akteur, { jahr: h.jahr, wohnung: { wohnobjektId: h.wohnobjektId } });
  return einheiten.map((e) => ({ ...e, feste: feste.filter((a) => a.wohnungId === e.id).map(({ jahr, status, fuer }) => ({ jahr, status, fuer })) }));
}

/** Wie `ladeBeteiligung` vor dem Schreiben: erst alle Abrechnungen des Hauses im Jahr sperren (nach Id), dann laden. */
export async function sperreUndLadeBeteiligung(tx: Tx, akteur: Akteur, h: { jahr: number; wohnobjektId: string }): Promise<BeteiligungsEinheit[]> {
  await tx.$queryRaw`
    SELECT a.id FROM "Abrechnung" a WHERE a.art = 'NEBENKOSTEN' AND a.jahr = ${h.jahr}
      AND EXISTS (SELECT 1 FROM "Wohnung" w WHERE w.id = a."wohnungId" AND w."wohnobjektId" = ${h.wohnobjektId})
    ORDER BY a.id FOR UPDATE`;
  return ladeBeteiligung(tx, akteur, h);
}

/** Vor dem Ändern oder Löschen von Hauskosten in der Transaktion: Zeilen sperren, dann die Sperre laden. */
export async function sperreUndPruefeHauskosten(tx: Tx, akteur: Akteur, hauskosten: { id: string; jahr: number }): Promise<HauskostenSperre | null> {
  await tx.$queryRaw`
    SELECT a.id FROM "Abrechnung" a WHERE EXISTS (
      SELECT 1 FROM "Abrechnungsposten" p JOIN "Hauskostenposten" h ON h.id = p."hauskostenpostenId"
      WHERE p."abrechnungId" = a.id AND h."hauskostenId" = ${hauskosten.id}
    ) ORDER BY a.id FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM "Hauskostenposten" WHERE "hauskostenId" = ${hauskosten.id} ORDER BY id FOR UPDATE`;
  return ladeHauskostenSperre(tx, akteur, hauskosten);
}

// ---------------------------------------------------------------------------------------------------------------
// Erfasste Grundsteuer (Regel 5)
// ---------------------------------------------------------------------------------------------------------------

export interface GrundsteuerSperre {
  meldung: string;
  /** Verweis auf die (erste) feste Abrechnung, nur im Bereich */
  href: string | null;
}

/** Sperren erfasster Grundsteuer (Id → Sperre; freie fehlen), gebündelt. Den Zugriff prüft der Aufrufer. */
export async function ladeGrundsteuerSperren(client: Tx | typeof db, akteur: Akteur, eintraege: readonly { id: string; jahr: number }[]): Promise<Record<string, GrundsteuerSperre>> {
  if (eintraege.length === 0) return {};
  const herkunft = await client.abrechnungsposten.findMany({
    where: { grundsteuerId: { in: eintraege.map((g) => g.id) }, abrechnung: bindendeAbrechnungBedingung() },
    select: { abrechnungId: true, grundsteuerId: true },
  });
  if (herkunft.length === 0) return {};
  const feste = await ladeFeste(client, akteur, { id: { in: [...new Set(herkunft.map((p) => p.abrechnungId))] } });
  const aus: Record<string, GrundsteuerSperre> = {};
  for (const g of eintraege) {
    const ids = new Set(herkunft.filter((p) => p.grundsteuerId === g.id).map((p) => p.abrechnungId));
    const darauf = feste.filter((a) => ids.has(a.id));
    if (darauf.length > 0) aus[g.id] = { meldung: grundsteuerMeldung(g.jahr, darauf), href: darauf.find((a) => a.href)?.href ?? null };
  }
  return aus;
}

/**
 * Vor dem Ändern oder Löschen einer Grundsteuer in der Transaktion: erst die Abrechnungen mit einem Posten daraus, dann die
 * Grundsteuer sperren, danach prüfen. Liefert den gesperrt gelesenen Stand (null = gibt es nicht mehr).
 */
export async function sperreUndPruefeGrundsteuer(tx: Tx, akteur: Akteur, id: string) {
  const zeilen = await tx.$queryRaw<{ id: string }[]>`
    SELECT a.id FROM "Abrechnung" a WHERE EXISTS (
      SELECT 1 FROM "Abrechnungsposten" p WHERE p."abrechnungId" = a.id AND p."grundsteuerId" = ${id}
    ) ORDER BY a.id FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM "Grundsteuer" WHERE id = ${id} FOR UPDATE`;
  const g = await tx.grundsteuer.findUnique({ where: { id }, select: { id: true, jahr: true, betragCent: true, wohnungId: true } });
  if (!g) return null;
  return { g, sperre: (await ladeGrundsteuerSperren(tx, akteur, [g]))[id] ?? null, abrechnungIds: zeilen.map((z) => z.id) };
}
