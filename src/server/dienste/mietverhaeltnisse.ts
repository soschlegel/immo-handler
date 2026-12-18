import { formatiereDatum, heute } from "@/lib/datum";
import { sortiereKontakte } from "@/lib/kontakt-rolle";
import { endeVorBeginn, findeUeberschneidung, type Zeitraum } from "@/lib/zeitraum";
import { EingabeFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeLesen, verlangeSchreiben, verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { aktuellBedingung, pruefe, pruefeAktualisiert, pruefeLoeschbar, pruefeVersion } from "./gemeinsam";
import { beendenSchema, mietverhaeltnisSchema, type MietverhaeltnisDaten } from "./schemata";

const UNBEKANNT = "Dieses Mietverhältnis gibt es nicht.";

/**
 * Mietverhältnisse (optional einer Wohnung) mit Wohnung und Mietern, neueste zuerst.
 * `aktuell`: true → nur aktuelle, false → nur nicht aktuelle (frühere und künftige).
 */
export async function listeMietverhaeltnisse(akteur: Akteur, filter: { wohnungId?: string; aktuell?: boolean } = {}) {
  verlangeLesen(akteur);
  const bedingung = aktuellBedingung(heute());
  return db.mietverhaeltnis.findMany({
    where: {
      ...(filter.wohnungId ? { wohnungId: filter.wohnungId } : {}),
      ...(filter.aktuell === true ? bedingung : filter.aktuell === false ? { NOT: bedingung } : {}),
    },
    orderBy: [{ beginn: "desc" }, { erstelltAm: "desc" }],
    include: {
      wohnung: { select: { id: true, bezeichnung: true, wohnobjekt: { select: { id: true, name: true } } } },
      mieter: { orderBy: { erstelltAm: "asc" } },
    },
  });
}

/** Mietverhältnis mit Wohnung, Wohnobjekt, Mietern und weiteren Kontakten. */
export async function holeMietverhaeltnis(akteur: Akteur, id: string) {
  verlangeLesen(akteur);
  const mv = await db.mietverhaeltnis.findUnique({
    where: { id },
    include: {
      wohnung: { select: { id: true, bezeichnung: true, wohnobjekt: { select: { id: true, name: true } } } },
      mieter: { orderBy: { erstelltAm: "asc" } },
      kontakte: true,
    },
  });
  if (!mv) throw new NichtGefundenFehler(UNBEKANNT);
  return { ...mv, kontakte: sortiereKontakte(mv.kontakte) };
}

/**
 * Sperrt die Wohnung für die Dauer der Transaktion (gleichzeitige Anlagen warten aufeinander)
 * und prüft, dass sich `neu` mit keinem anderen Mietverhältnis der Wohnung überschneidet.
 */
async function pruefeUeberschneidung(tx: Tx, wohnungId: string, neu: Zeitraum, ohneId?: string) {
  const gesperrt = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM "Wohnung" WHERE id = ${wohnungId} FOR UPDATE`;
  if (gesperrt.length === 0) throw new NichtGefundenFehler("Diese Wohnung gibt es nicht.");
  const andere = await tx.mietverhaeltnis.findMany({
    where: { wohnungId },
    select: { id: true, beginn: true, ende: true },
  });
  const treffer = findeUeberschneidung(andere, neu, ohneId);
  if (treffer) {
    const bis = treffer.ende ? `bis ${formatiereDatum(treffer.ende)}` : "ohne Ende";
    throw new RegelFehler(
      `Der Zeitraum überschneidet sich mit dem Mietverhältnis ab ${formatiereDatum(treffer.beginn)} ${bis}.`,
      "beginn",
    );
  }
}

function zuPrisma(d: MietverhaeltnisDaten) {
  return {
    beginn: d.beginn,
    ende: d.ende,
    kaltmieteCent: d.kaltmiete,
    nebenkostenVorauszahlungCent: d.nebenkostenVorauszahlung,
    kautionCent: d.kaution,
    notiz: d.notiz,
  };
}

export async function legeMietverhaeltnisAn(akteur: Akteur, wohnungId: string, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const daten = pruefe(mietverhaeltnisSchema, eingabe);
  return db.$transaction(async (tx) => {
    await pruefeUeberschneidung(tx, wohnungId, daten);
    const mv = await tx.mietverhaeltnis.create({
      data: { ...zuPrisma(daten), wohnungId, mieter: { create: daten.mieter } },
    });
    await auditEintrag(tx, akteur, "anlegen", "Mietverhaeltnis", mv.id, {
      wohnungId,
      mieter: daten.mieter.map((m) => m.name),
    });
    return mv;
  });
}

/** Ändert Zeitraum, Beträge und Mieter (die Mieterliste wird vollständig ersetzt). */
export async function aendereMietverhaeltnis(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const daten = pruefe(mietverhaeltnisSchema, eingabe);
  return db.$transaction(async (tx) => {
    const alt = await tx.mietverhaeltnis.findUnique({ where: { id }, select: { wohnungId: true } });
    if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
    await pruefeUeberschneidung(tx, alt.wohnungId, daten, id);
    const { count } = await tx.mietverhaeltnis.updateMany({
      where: { id, version },
      data: { ...zuPrisma(daten), version: { increment: 1 } },
    });
    await pruefeAktualisiert(count, () => tx.mietverhaeltnis.findUnique({ where: { id } }), UNBEKANNT);
    await tx.mieter.deleteMany({ where: { mietverhaeltnisId: id } });
    await tx.mieter.createMany({ data: daten.mieter.map((m) => ({ ...m, mietverhaeltnisId: id })) });
    await auditEintrag(tx, akteur, "aendern", "Mietverhaeltnis", id, { mieter: daten.mieter.map((m) => m.name) });
    return tx.mietverhaeltnis.findUniqueOrThrow({ where: { id } });
  });
}

/** Setzt das Enddatum. */
export async function beendeMietverhaeltnis(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const { ende } = pruefe(beendenSchema, eingabe);
  return db.$transaction(async (tx) => {
    const alt = await tx.mietverhaeltnis.findUnique({ where: { id }, select: { wohnungId: true, beginn: true } });
    if (!alt) throw new NichtGefundenFehler(UNBEKANNT);
    if (endeVorBeginn({ beginn: alt.beginn, ende })) {
      throw new EingabeFehler({ ende: "Das Ende darf nicht vor dem Beginn liegen." });
    }
    await pruefeUeberschneidung(tx, alt.wohnungId, { beginn: alt.beginn, ende }, id);
    const { count } = await tx.mietverhaeltnis.updateMany({
      where: { id, version },
      data: { ende, version: { increment: 1 } },
    });
    await pruefeAktualisiert(count, () => tx.mietverhaeltnis.findUnique({ where: { id } }), UNBEKANNT);
    await auditEintrag(tx, akteur, "beenden", "Mietverhaeltnis", id, { ende: formatiereDatum(ende) });
    return tx.mietverhaeltnis.findUniqueOrThrow({ where: { id } });
  });
}

export async function loescheMietverhaeltnis(akteur: Akteur, id: string) {
  verlangeVerwalten(akteur);
  return db.$transaction(async (tx) => {
    const mv = await tx.mietverhaeltnis.findUnique({
      where: { id },
      include: { _count: { select: { abrechnungen: true, dokumente: true, emails: true, emailRegeln: true, kontakte: true } } },
    });
    if (!mv) throw new NichtGefundenFehler(UNBEKANNT);
    pruefeLoeschbar("Das Mietverhältnis", [
      [mv._count.abrechnungen, "Abrechnung", "Abrechnungen"],
      [mv._count.dokumente, "Dokument", "Dokumente"],
      [mv._count.emails, "E-Mail", "E-Mails"],
      [mv._count.emailRegeln, "E-Mail-Regel", "E-Mail-Regeln"],
      [mv._count.kontakte, "Kontakt", "Kontakte"],
    ]);
    await tx.mietverhaeltnis.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "Mietverhaeltnis", id, { wohnungId: mv.wohnungId });
    return { wohnungId: mv.wohnungId };
  });
}
