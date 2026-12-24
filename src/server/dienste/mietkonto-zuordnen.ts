// Mietbuchungen ohne Mietverhältnis zuordnen (Paket „mietkonto“, Entscheidung des Eigentümers: Knopf „Zuordnen“ mit
// Rückfrage). Betroffen sind Einnahmen der Kategorien Miete und Nebenkosten-Vorauszahlung an der Einheit dieses
// Mietverhältnisses ohne Mietverhältnis, deren Datum in seiner Laufzeit liegt (bei offenem Ende bis heute und
// später). Buchungen am Wohnobjekt bleiben außen vor. Rechte wie Buchung ändern (ab EDITOR im Bereich, auch per
// Key); je Buchung steigt die Version, ein AuditLog-Eintrag für die Aktion mit Anzahl und Summe.

import type { Prisma } from "@/generated/prisma/client";
import { formatiereDatum } from "@/lib/datum";
import { verlangeLesen, verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { MV_UNBEKANNT } from "@/server/mietkonto/mv";
import { NichtGefundenFehler } from "@/server/access/fehler";

async function bedingung(tx: Tx | typeof db, mietverhaeltnisId: string): Promise<Prisma.BuchungWhereInput> {
  const mv = await tx.mietverhaeltnis.findUnique({ where: { id: mietverhaeltnisId }, select: { wohnungId: true, beginn: true, ende: true } });
  if (!mv) throw new NichtGefundenFehler(MV_UNBEKANNT);
  return {
    wohnungId: mv.wohnungId,
    mietverhaeltnisId: null,
    art: "EINNAHME",
    kategorie: { in: ["MIETE", "NEBENKOSTEN_VORAUSZAHLUNG"] },
    datum: { gte: mv.beginn, ...(mv.ende ? { lte: mv.ende } : {}) },
  };
}

/** Anzahl, Summe und Zeitraum der Buchungen, die zugeordnet würden (für Hinweis und Rückfrage). */
export async function mietbuchungenOhneMietverhaeltnis(akteur: Akteur, mietverhaeltnisId: string) {
  verlangeLesen(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "lesen", MV_UNBEKANNT);
  const where = await bedingung(db, mietverhaeltnisId);
  const a = await db.buchung.aggregate({ where, _count: { _all: true }, _sum: { betragCent: true }, _min: { datum: true }, _max: { datum: true } });
  return { anzahl: a._count._all, summeCent: a._sum.betragCent ?? 0, von: a._min.datum, bis: a._max.datum };
}

/** Ordnet die Buchungen (siehe Dateikopf) diesem Mietverhältnis zu. */
export async function ordneMietbuchungenZu(akteur: Akteur, mietverhaeltnisId: string) {
  verlangeSchreiben(akteur);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "aendern", MV_UNBEKANNT);
  return db.$transaction(async (tx) => {
    const where = await bedingung(tx, mietverhaeltnisId);
    const treffer = await tx.buchung.findMany({ where, select: { id: true, betragCent: true, datum: true } });
    if (treffer.length === 0) return { anzahl: 0, summeCent: 0, buchungIds: [] };
    await tx.buchung.updateMany({ where: { id: { in: treffer.map((b) => b.id) } }, data: { mietverhaeltnisId, version: { increment: 1 } } });
    const summeCent = treffer.reduce((s, b) => s + b.betragCent, 0);
    const daten = treffer.map((b) => b.datum.getTime());
    await auditEintrag(tx, akteur, "mietbuchungen-zuordnen", "Mietverhaeltnis", mietverhaeltnisId, {
      anzahl: treffer.length,
      summeCent,
      von: formatiereDatum(new Date(Math.min(...daten))),
      bis: formatiereDatum(new Date(Math.max(...daten))),
      buchungen: treffer.map((b) => b.id),
    });
    return { anzahl: treffer.length, summeCent, buchungIds: treffer.map((b) => b.id) };
  });
}
