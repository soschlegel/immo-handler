// Das Angebot einer Einheit (Paket „neuvermietung“): einzige Stelle, die Kaltmiete, Nebenkosten, Kaution und „frei ab“ für Links, Exposé (PDF,
// REST/MCP), Mietangebot, Vertragsentwurf und „Als Mieter übernehmen“ liefert. Ohne Akteur: Rechte prüfen die Dienste vorher.
//
// 1. „offen“: Es läuft eine Neuvermietung – ihr Angebot, so wie es dort steht (leer bleibt leer).
// 2. „letzte“: keine offene, aber eine frühere – deren Angebot; ein „frei ab“ in der Vergangenheit gilt nicht mehr.
// 3. „vorschlag“: noch nie eine – womit eine neue beginnen würde (`startAngebot`), überall als Vorschlag gekennzeichnet.
//
// In einer Transaktion nutzbar: Abfragen laufen nacheinander.

import type { Prisma } from "@/generated/prisma/client";
import { heute, plusTage } from "@/lib/datum";
import { vorauszahlungCent } from "@/lib/neuvermietung/angebot";
import { auditEintrag } from "@/server/audit";
import type { Akteur } from "@/server/access/regeln";
import type { db, Tx } from "@/server/db";

type Client = Tx | typeof db;

export const ANGEBOT = {
  kaltmieteCent: true,
  kalteNebenkostenCent: true,
  heizkostenCent: true,
  haushaltsstromCent: true,
  aufteilungPruefen: true,
  kautionCent: true,
  freiAb: true,
  tiere: true,
  linkAnschrift: true,
  linkZimmer: true,
  linkFlaeche: true,
  einkommensFrage: true,
  schwelleCent: true,
} satisfies Prisma.NeuvermietungSelect;
export type Angebot = Prisma.NeuvermietungGetPayload<{ select: typeof ANGEBOT }>;

const LEER: Angebot = {
  kaltmieteCent: null,
  kalteNebenkostenCent: null,
  heizkostenCent: null,
  haushaltsstromCent: null,
  aufteilungPruefen: false,
  kautionCent: null,
  freiAb: null,
  tiere: null,
  linkAnschrift: true,
  linkZimmer: true,
  linkFlaeche: true,
  einkommensFrage: "SCHWELLE",
  schwelleCent: null,
};

/** Nur die Felder des Angebots, ohne Id und Verwaltungsfelder. */
export const nurAngebot = (x: Angebot): Angebot => Object.fromEntries(Object.keys(ANGEBOT).map((k) => [k, x[k as keyof Angebot]])) as Angebot;

const letzteNeuvermietung = (client: Client, wohnungId: string) =>
  client.neuvermietung.findFirst({
    where: { wohnungId, abgeschlossenAm: { not: null } },
    select: { id: true, abschluss: true, begonnenAm: true, ...ANGEBOT },
    orderBy: [{ abgeschlossenAm: "desc" }, { erstelltAm: "desc" }, { id: "asc" }],
  });

/** Ein Gesamtbetrag ohne Aufteilung: zählt als kalte Nebenkosten, mit Vermerk zum Prüfen. */
const ausSumme = (cent: number | null) => ({ kalteNebenkostenCent: cent, heizkostenCent: null, haushaltsstromCent: null, aufteilungPruefen: cent !== null });

/**
 * Womit eine neue Neuvermietung beginnt: Beträge des letzten Mietverhältnisses, wenn die letzte Neuvermietung mit ihm endete (die Miete kann
 * seitdem gestiegen sein), sonst die der letzten Neuvermietung, sonst die früheren Exposé-Angaben, sonst das letzte Mietverhältnis. „Frei ab“:
 * ein noch künftiger Tag aus derselben Quelle, sonst der Tag nach dem Mietende.
 */
export async function startAngebot(client: Client, wohnungId: string, stichtag: Date = heute()): Promise<Angebot> {
  const nv = await letzteNeuvermietung(client, wohnungId);
  const mv = await client.mietverhaeltnis.findFirst({
    where: { wohnungId },
    select: { beginn: true, ende: true, kaltmieteCent: true, nebenkostenVorauszahlungCent: true, kautionCent: true },
    orderBy: [{ beginn: "desc" }, { id: "asc" }],
  });
  const alt = nv ? null : await client.expose.findUnique({ where: { wohnungId }, select: { altKaltmieteCent: true, altNebenkostenCent: true, altKautionCent: true, altFreiAb: true } });
  const kuenftig = (d: Date | null | undefined) => (d && d.getTime() >= stichtag.getTime() ? d : null);
  const nachMietende = mv?.ende && mv.ende.getTime() >= stichtag.getTime() ? plusTage(mv.ende, 1) : null;

  if (nv) {
    const angebot = nurAngebot(nv);
    const vermietet = nv.abschluss === "VERMIETET";
    const basis = { ...angebot, freiAb: (vermietet ? null : kuenftig(angebot.freiAb)) ?? nachMietende };
    if (!vermietet || !mv || mv.beginn.getTime() < nv.begonnenAm.getTime()) return basis;
    const gleich = vorauszahlungCent(angebot) === mv.nebenkostenVorauszahlungCent;
    return { ...basis, kaltmieteCent: mv.kaltmieteCent, kautionCent: mv.kautionCent ?? angebot.kautionCent, ...(gleich ? {} : ausSumme(mv.nebenkostenVorauszahlungCent)) };
  }
  return {
    ...LEER,
    kaltmieteCent: alt?.altKaltmieteCent ?? mv?.kaltmieteCent ?? null,
    ...ausSumme(alt?.altNebenkostenCent ?? mv?.nebenkostenVorauszahlungCent ?? null),
    kautionCent: alt?.altKautionCent ?? mv?.kautionCent ?? null,
    freiAb: kuenftig(alt?.altFreiAb) ?? nachMietende,
  };
}

export type AngebotQuelle = "offen" | "letzte" | "vorschlag";
export interface GeltendesAngebot {
  quelle: AngebotQuelle;
  neuvermietungId: string | null;
  angebot: Angebot;
}

/** Das geltende Angebot der Einheit (Regeln im Dateikopf). */
export async function ladeAngebot(client: Client, wohnungId: string, stichtag: Date = heute()): Promise<GeltendesAngebot> {
  const offen = await client.neuvermietung.findFirst({ where: { wohnungId, abgeschlossenAm: null }, select: { id: true, ...ANGEBOT } });
  if (offen) return { quelle: "offen", neuvermietungId: offen.id, angebot: nurAngebot(offen) };
  const nv = await letzteNeuvermietung(client, wohnungId);
  if (!nv) return { quelle: "vorschlag", neuvermietungId: null, angebot: await startAngebot(client, wohnungId, stichtag) };
  const angebot = nurAngebot(nv);
  return { quelle: "letzte", neuvermietungId: nv.id, angebot: { ...angebot, freiAb: angebot.freiAb && angebot.freiAb.getTime() >= stichtag.getTime() ? angebot.freiAb : null } };
}

/** Sperrt die Zeile bis zum Ende der Transaktion. Immer vor Interessent und Link sperren (sonst Verklemmung mit Abschließen). */
export async function sperreNeuvermietung(tx: Tx, id: string | null): Promise<void> {
  if (id) await tx.$queryRaw`SELECT id FROM "Neuvermietung" WHERE id = ${id} FOR UPDATE`;
}

/** Legt eine Neuvermietung an; die Einheit hat noch keine offene (Aufrufer hält die Sperre aus `sichereNeuvermietungInTx`). */
async function legeAn(tx: Tx, akteur: Akteur, wohnungId: string, daten: Prisma.NeuvermietungUncheckedUpdateInput) {
  const start = await startAngebot(tx, wohnungId);
  const x = await tx.neuvermietung.create({ data: { ...start, ...(daten as Partial<Prisma.NeuvermietungUncheckedCreateInput>), wohnungId, begonnenAm: heute() }, select: { id: true } });
  await auditEintrag(tx, akteur, "anlegen", "Neuvermietung", x.id, { wohnungId });
  return x.id;
}

/** Die offene Neuvermietung der Einheit, gesperrt; fehlt sie, entsteht sie mit dem Startangebot (`daten` geht vor). */
export async function sichereNeuvermietungInTx(tx: Tx, akteur: Akteur, wohnungId: string, daten: Prisma.NeuvermietungUncheckedUpdateInput = {}): Promise<{ id: string; neu: boolean }> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`neuvermietung:${wohnungId}`}))`;
  const offen = await tx.neuvermietung.findFirst({ where: { wohnungId, abgeschlossenAm: null }, select: { id: true } });
  if (offen) {
    await sperreNeuvermietung(tx, offen.id);
    // Zwischen Lesen und Sperren abgeschlossen: dann beginnt eine neue.
    if (await tx.neuvermietung.count({ where: { id: offen.id, abgeschlossenAm: null } })) return { id: offen.id, neu: false };
  }
  return { id: await legeAn(tx, akteur, wohnungId, daten), neu: true };
}

/**
 * Steht im Angebot noch keine Miete, merkt es sich die des ersten Links – sonst müsste sie in jedem Link neu eingetippt werden. Vorhandene
 * Werte ändert ein Link nie.
 */
export async function merkeMieteInTx(tx: Tx, akteur: Akteur, id: string, link: { kaltmieteCent: number | null; nebenkostenCent: number | null }): Promise<void> {
  const a = await tx.neuvermietung.findUniqueOrThrow({ where: { id }, select: { kaltmieteCent: true, kalteNebenkostenCent: true, heizkostenCent: true, haushaltsstromCent: true } });
  const daten = {
    ...(a.kaltmieteCent === null && link.kaltmieteCent !== null ? { kaltmieteCent: link.kaltmieteCent } : {}),
    ...(vorauszahlungCent(a) === null && link.nebenkostenCent !== null ? ausSumme(link.nebenkostenCent) : {}),
  };
  if (Object.keys(daten).length === 0) return;
  await tx.neuvermietung.update({ where: { id }, data: { ...daten, version: { increment: 1 } } });
  await auditEintrag(tx, akteur, "aendern", "Neuvermietung", id, { felder: Object.keys(daten), ausLink: true });
}

/**
 * Schließt eine offene Neuvermietung ab und widerruft den offenen Link der Einheit; false, wenn sie schon abgeschlossen ist. Was mit den offenen
 * Interessenten geschieht, entscheidet der Aufrufer.
 */
export async function schliesseInTx(tx: Tx, akteur: Akteur, id: string, o: { abschluss: "VERMIETET" | "ABGEBROCHEN"; mietverhaeltnisId?: string | null }): Promise<boolean> {
  await sperreNeuvermietung(tx, id);
  const { count } = await tx.neuvermietung.updateMany({
    where: { id, abgeschlossenAm: null },
    data: { abgeschlossenAm: heute(), abschluss: o.abschluss, mietverhaeltnisId: o.mietverhaeltnisId ?? null, version: { increment: 1 } },
  });
  if (count === 0) return false;
  const links = await tx.interessentLink.updateMany({ where: { neuvermietungId: id, interessentId: null, widerrufenAm: null }, data: { widerrufenAm: new Date() } });
  await auditEintrag(tx, akteur, "abschliessen", "Neuvermietung", id, { abschluss: o.abschluss, ...(o.mietverhaeltnisId ? { mietverhaeltnisId: o.mietverhaeltnisId } : {}), offeneLinksWiderrufen: links.count });
  return true;
}
