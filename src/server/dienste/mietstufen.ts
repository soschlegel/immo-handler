// Mietstufen (Paket „mietkonto“, Mietverlauf): Kaltmiete und Vorauszahlung „ab Datum“ mit Grund und Notiz. Die erste
// Stufe beginnt immer mit dem Mietverhältnis (ihr Datum folgt dem Beginn) und lässt sich nicht löschen.
//
// Die Felder `Mietverhaeltnis.kaltmieteCent`/`nebenkostenVorauszahlungCent` bleiben als „heute gültige Stufe“
// bestehen, weil viele Stellen sie lesen (Übersicht, Exposé-Vorschlag, Mietvertrag …). Nachgeführt werden sie an
// einer Stelle, `fuehreMieteNach`: im selben Schritt wie jede Änderung an Stufen oder am Mietverhältnis, und für
// Stufen, die erst in der Zukunft beginnen, jede Minute im Worker (`fuehreAlleMietenNach`, ändert nur bei Abweichung).
// Agent: Nachführen statt bei jedem Lesen rechnen – so bleiben alle Leser unverändert und Filter/Summen in der
// Datenbank (Übersicht „Kaltmiete im Monat“) richtig; der Worker schließt die Lücke am Stichtag.
//
// Rechte wie beim Mietverhältnis: Lesen ab VIEWER im Bereich, Anlegen und Ändern ab EDITOR (auch per Schreib-Key),
// Löschen als Unterangabe (Web-Sitzung). Jede Änderung mit baseVersion und AuditLog.

import { z } from "zod";
import { formatiereDatum, heute } from "@/lib/datum";
import { stichtagBisEnde } from "@/lib/mieterhoehung/mietende";
import { MIETSTUFE_GRUENDE, stufeAm } from "@/lib/mietkonto/stufen";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeUnterangabeLoeschen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag, systemEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { blattAbfrage, zaehleFuerBlatt, type Blatt } from "./blatt";
import { istDoppelt, pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { datumPflicht, euroOpt, euroPflicht, optText } from "./schemata";

const UNBEKANNT = "Diese Mietstufe gibt es nicht.";
const MV_UNBEKANNT = "Dieses Mietverhältnis gibt es nicht.";
export const MELDUNG_ERSTE_STUFE = "Die erste Stufe beginnt mit dem Mietverhältnis; ihr Datum folgt dem Mietbeginn.";
export const MELDUNG_STUFE_DOPPELT = "Ab diesem Tag gibt es schon eine Stufe. Bitte diese ändern.";

export const mietstufeSchema = z.object({
  gueltigAb: datumPflicht("Bitte angeben, ab wann die Miete gilt."),
  kaltmiete: euroPflicht("Bitte die Kaltmiete angeben."),
  nebenkostenVorauszahlung: euroOpt(),
  grund: z.enum(MIETSTUFE_GRUENDE, { error: "Bitte einen Grund wählen." }).default("VEREINBARUNG"),
  notiz: optText(2000),
});
export type MietstufeDaten = z.output<typeof mietstufeSchema>;

const nichtNegativ = (d: MietstufeDaten) => {
  if (d.kaltmiete < 0) throw new EingabeFehler({ kaltmiete: "Die Kaltmiete darf nicht negativ sein." });
  if ((d.nebenkostenVorauszahlung ?? 0) < 0) throw new EingabeFehler({ nebenkostenVorauszahlung: "Die Vorauszahlung darf nicht negativ sein." });
};

/** Stufen eines Mietverhältnisses, älteste zuerst (mit Blatt: eine Seite, für REST und MCP). */
export async function listeMietstufen(akteur: Akteur, mietverhaeltnisId: string, blatt?: Blatt) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "lesen", MV_UNBEKANNT);
  const where = { mietverhaeltnisId };
  await zaehleFuerBlatt(blatt, () => db.mietstufe.count({ where }));
  return db.mietstufe.findMany({ where, orderBy: [{ gueltigAb: "asc" }, { id: "asc" }], ...blattAbfrage(blatt) });
}

export async function holeMietstufe(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const stufe = await db.mietstufe.findUnique({ where: { id } });
  if (!stufe) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, { mietverhaeltnisId: stufe.mietverhaeltnisId }, "lesen", UNBEKANNT);
  return stufe;
}

/**
 * Setzt die Felder des Mietverhältnisses auf die am Stichtag gültige Stufe (eine Stelle, siehe Dateikopf); nach dem Mietende
 * bleibt es die zuletzt geltende, spätere Staffeln wirken nicht (src/lib/mieterhoehung/mietende.ts). Erhöht die
 * Version nur bei einer Abweichung (ein offenes Formular mit alten Beträgen soll nicht still zurückschreiben).
 */
export async function fuehreMieteNach(tx: Tx, mietverhaeltnisId: string, stichtag: Date = heute()): Promise<boolean> {
  const stufen = await tx.mietstufe.findMany({ where: { mietverhaeltnisId } });
  const mv = await tx.mietverhaeltnis.findUnique({ where: { id: mietverhaeltnisId }, select: { ende: true, kaltmieteCent: true, nebenkostenVorauszahlungCent: true } });
  if (!mv) return false;
  const stufe = stufeAm(stufen, stichtagBisEnde(stichtag, mv.ende));
  if (!stufe || (mv.kaltmieteCent === stufe.kaltmieteCent && mv.nebenkostenVorauszahlungCent === stufe.nebenkostenVorauszahlungCent)) return false;
  await tx.mietverhaeltnis.update({
    where: { id: mietverhaeltnisId },
    data: { kaltmieteCent: stufe.kaltmieteCent, nebenkostenVorauszahlungCent: stufe.nebenkostenVorauszahlungCent, version: { increment: 1 } },
  });
  return true;
}

/**
 * Paket „mieterhoehung“: Künftige Staffeln tragen neben der vereinbarten Kaltmiete auch die Vorauszahlung. Ändert sich diese ab
 * `ab`, ziehen spätere Staffeln mit der alten Vorauszahlung mit – sonst fiele sie am Tag der Staffel still zurück. Endet an
 * der ersten späteren Stufe, die keine Staffel ist oder eine andere Vorauszahlung hat.
 */
async function fuehreVorauszahlungInStaffelnNach(tx: Tx, mietverhaeltnisId: string, ab: Date, alt: number | null, neu: number | null) {
  if (alt === neu) return;
  const spaetere = await tx.mietstufe.findMany({ where: { mietverhaeltnisId, gueltigAb: { gt: ab } }, orderBy: { gueltigAb: "asc" }, select: { id: true, grund: true, nebenkostenVorauszahlungCent: true } });
  for (const stufe of spaetere) {
    if (stufe.grund !== "STAFFEL" || stufe.nebenkostenVorauszahlungCent !== alt) return;
    await tx.mietstufe.update({ where: { id: stufe.id }, data: { nebenkostenVorauszahlungCent: neu, version: { increment: 1 } } });
  }
}

/** Worker: alle Mietverhältnisse mit mehreren Stufen nachführen (z. B. eine Erhöhung ab dem 1. des Monats). */
export async function fuehreAlleMietenNach(stichtag: Date = heute()): Promise<number> {
  const kandidaten = await db.mietstufe.groupBy({ by: ["mietverhaeltnisId"], _count: { _all: true }, having: { mietverhaeltnisId: { _count: { gt: 1 } } } });
  let geaendert = 0;
  for (const k of kandidaten) {
    const neu = await db.$transaction(async (tx) => {
      if (!(await fuehreMieteNach(tx, k.mietverhaeltnisId, stichtag))) return false;
      await systemEintrag(tx, "miete-nachfuehren", "Mietverhaeltnis", k.mietverhaeltnisId, { stichtag: formatiereDatum(stichtag) });
      return true;
    });
    if (neu) geaendert++;
  }
  return geaendert;
}

async function ladeMv(tx: Tx, id: string) {
  const mv = await tx.mietverhaeltnis.findUnique({ where: { id }, select: { id: true, beginn: true, ende: true } });
  if (!mv) throw new NichtGefundenFehler(MV_UNBEKANNT);
  return mv;
}

function pruefeDatum(mv: { beginn: Date; ende: Date | null }, gueltigAb: Date) {
  if (gueltigAb.getTime() <= mv.beginn.getTime()) {
    throw new EingabeFehler({ gueltigAb: `Eine neue Stufe beginnt nach dem Mietbeginn (${formatiereDatum(mv.beginn)}). Die erste Stufe bitte ändern.` });
  }
  if (mv.ende && gueltigAb.getTime() > mv.ende.getTime()) {
    throw new EingabeFehler({ gueltigAb: `Das Mietverhältnis endet am ${formatiereDatum(mv.ende)}.` });
  }
}

const zuPrisma = (d: MietstufeDaten) => ({
  gueltigAb: d.gueltigAb,
  kaltmieteCent: d.kaltmiete,
  nebenkostenVorauszahlungCent: d.nebenkostenVorauszahlung,
  grund: d.grund,
  notiz: d.notiz,
});

/**
 * Neue Stufe in einer laufenden Transaktion (Prüfung des Datums, Nachführen, AuditLog); Rechte prüft der Aufrufer.
 * Paket „nebenkosten“: auch für die neue Vorauszahlung aus einer Abrechnung. Doppeltes Datum → Prisma-Fehler (P2002).
 */
export async function legeStufeInTx(tx: Tx, akteur: Akteur, mietverhaeltnisId: string, daten: MietstufeDaten) {
  pruefeDatum(await ladeMv(tx, mietverhaeltnisId), daten.gueltigAb);
  const davor = await tx.mietstufe.findFirst({ where: { mietverhaeltnisId, gueltigAb: { lt: daten.gueltigAb } }, orderBy: { gueltigAb: "desc" }, select: { nebenkostenVorauszahlungCent: true } });
  const stufe = await tx.mietstufe.create({ data: { ...zuPrisma(daten), mietverhaeltnisId } });
  if (davor) await fuehreVorauszahlungInStaffelnNach(tx, mietverhaeltnisId, daten.gueltigAb, davor.nebenkostenVorauszahlungCent, daten.nebenkostenVorauszahlung);
  await fuehreMieteNach(tx, mietverhaeltnisId);
  await auditEintrag(tx, akteur, "anlegen", "Mietstufe", stufe.id, {
    mietverhaeltnisId,
    gueltigAb: formatiereDatum(stufe.gueltigAb),
    kaltmieteCent: stufe.kaltmieteCent,
    nebenkostenVorauszahlungCent: stufe.nebenkostenVorauszahlungCent,
    grund: stufe.grund,
  });
  return stufe;
}

/** Neue Stufe „Miete ändern ab …“ (z. B. Erhöhung). */
export async function legeMietstufeAn(akteur: Akteur, mietverhaeltnisId: string, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const daten = pruefe(mietstufeSchema, eingabe);
  nichtNegativ(daten);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "aendern", MV_UNBEKANNT);
  try {
    return await db.$transaction((tx) => legeStufeInTx(tx, akteur, mietverhaeltnisId, daten));
  } catch (fehler) {
    if (istDoppelt(fehler)) throw new EingabeFehler({ gueltigAb: MELDUNG_STUFE_DOPPELT });
    throw fehler;
  }
}

/** Korrigiert eine Stufe (Tippfehler). Bei der ersten Stufe bleibt das Datum der Mietbeginn. */
export async function aendereMietstufe(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(mietstufeSchema, eingabe);
  nichtNegativ(daten);
  const alt = await db.mietstufe.findUnique({ where: { id }, select: { mietverhaeltnisId: true } });
  if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, { mietverhaeltnisId: alt.mietverhaeltnisId }, "aendern", UNBEKANNT);
  try {
    return await db.$transaction(async (tx) => {
      const mv = await ladeMv(tx, alt.mietverhaeltnisId);
      const vorher = await tx.mietstufe.findUnique({ where: { id }, select: { gueltigAb: true, nebenkostenVorauszahlungCent: true } });
      if (!vorher) throw new NichtGefundenFehler(UNBEKANNT);
      const erste = vorher.gueltigAb.getTime() === mv.beginn.getTime();
      if (erste && daten.gueltigAb.getTime() !== mv.beginn.getTime()) throw new EingabeFehler({ gueltigAb: MELDUNG_ERSTE_STUFE });
      if (!erste) pruefeDatum(mv, daten.gueltigAb);
      const { count } = await tx.mietstufe.updateMany({ where: { id, version }, data: { ...zuPrisma(daten), version: { increment: 1 } } });
      await pruefeAktualisiert(count, () => tx.mietstufe.findUnique({ where: { id } }), UNBEKANNT);
      await fuehreVorauszahlungInStaffelnNach(tx, alt.mietverhaeltnisId, daten.gueltigAb, vorher.nebenkostenVorauszahlungCent, daten.nebenkostenVorauszahlung);
      await fuehreMieteNach(tx, alt.mietverhaeltnisId);
      await auditEintrag(tx, akteur, "aendern", "Mietstufe", id, {
        mietverhaeltnisId: alt.mietverhaeltnisId,
        gueltigAb: formatiereDatum(daten.gueltigAb),
        kaltmieteCent: daten.kaltmiete,
        nebenkostenVorauszahlungCent: daten.nebenkostenVorauszahlung,
      });
      return tx.mietstufe.findUniqueOrThrow({ where: { id } });
    });
  } catch (fehler) {
    if (istDoppelt(fehler)) throw new EingabeFehler({ gueltigAb: MELDUNG_STUFE_DOPPELT });
    throw fehler;
  }
}

/** Löscht eine Stufe außer der ersten (Unterangabe: Web-Sitzung ab EDITOR). */
export async function loescheMietstufe(akteur: Akteur, id: string) {
  verlangeUnterangabeLoeschen(akteur);
  const stufe = await db.mietstufe.findUnique({ where: { id } });
  if (!stufe) throw new NichtGefundenFehler(UNBEKANNT);
  await verlangeOrt(akteur, { mietverhaeltnisId: stufe.mietverhaeltnisId }, "aendern", UNBEKANNT);
  return db.$transaction(async (tx) => {
    const mv = await ladeMv(tx, stufe.mietverhaeltnisId);
    if (stufe.gueltigAb.getTime() <= mv.beginn.getTime()) throw new RegelFehler("Die erste Stufe gehört zum Mietverhältnis und lässt sich nicht löschen.");
    await tx.mietstufe.delete({ where: { id } });
    await fuehreMieteNach(tx, stufe.mietverhaeltnisId);
    await auditEintrag(tx, akteur, "loeschen", "Mietstufe", id, {
      mietverhaeltnisId: stufe.mietverhaeltnisId,
      gueltigAb: formatiereDatum(stufe.gueltigAb),
      kaltmieteCent: stufe.kaltmieteCent,
    });
    return { mietverhaeltnisId: stufe.mietverhaeltnisId };
  });
}

/**
 * Für das Mietverhältnis (anlegen und ändern, im selben Schritt): erste Stufe am Mietbeginn halten und die Beträge
 * aus dem Formular bzw. `update_mietverhaeltnis` in die heute gültige Stufe schreiben (abwärtsverträglich; für eine
 * Erhöhung gibt es „Miete ändern ab …“). Danach nachführen.
 */
export async function gleicheStufenMitMietverhaeltnisAb(
  tx: Tx,
  mv: { id: string; beginn: Date; ende: Date | null },
  betraege: { kaltmieteCent: number; nebenkostenVorauszahlungCent: number | null },
  vorher: { beginn: Date; kaltmieteCent: number; nebenkostenVorauszahlungCent: number | null } | null,
) {
  const stufen = await tx.mietstufe.findMany({ where: { mietverhaeltnisId: mv.id }, orderBy: { gueltigAb: "asc" } });
  if (stufen.length === 0) {
    await tx.mietstufe.create({ data: { mietverhaeltnisId: mv.id, gueltigAb: mv.beginn, ...betraege } });
    return;
  }
  const erste = stufen[0];
  if (erste.gueltigAb.getTime() !== mv.beginn.getTime()) {
    const spaetere = stufen.slice(1).find((x) => x.gueltigAb.getTime() <= mv.beginn.getTime());
    if (spaetere) {
      throw new EingabeFehler({
        beginn: `Ab ${formatiereDatum(spaetere.gueltigAb)} gilt schon eine spätere Mietstufe. Bitte den Beginn davor wählen oder die Stufe zuerst löschen.`,
      });
    }
    await tx.mietstufe.update({ where: { id: erste.id }, data: { gueltigAb: mv.beginn, version: { increment: 1 } } });
    erste.gueltigAb = mv.beginn;
  }
  const geaendert =
    !vorher || vorher.kaltmieteCent !== betraege.kaltmieteCent || vorher.nebenkostenVorauszahlungCent !== betraege.nebenkostenVorauszahlungCent;
  if (geaendert) {
    const heutige = stufeAm(stufen, stichtagBisEnde(heute(), mv.ende))!;
    if (heutige.kaltmieteCent !== betraege.kaltmieteCent || heutige.nebenkostenVorauszahlungCent !== betraege.nebenkostenVorauszahlungCent) {
      await tx.mietstufe.update({ where: { id: heutige.id }, data: { ...betraege, version: { increment: 1 } } });
      await fuehreVorauszahlungInStaffelnNach(tx, mv.id, heutige.gueltigAb, heutige.nebenkostenVorauszahlungCent, betraege.nebenkostenVorauszahlungCent);
    }
  }
  await fuehreMieteNach(tx, mv.id);
}
