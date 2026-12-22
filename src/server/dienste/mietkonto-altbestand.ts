// Mietkonto, Altbestand und Mieterbereich (Paket „mietkonto“): „Konto geführt ab“ mit Anfangssaldo (frühere Monate
// gelten als ausgeglichen; Vorschau für die Rückfrage, was sich am Saldo ändert) und die Freigabe „Mietkonto für
// Mieter sichtbar“ (nur ein Mensch über die Web-Sitzung). Rechte wie Buchungen am Mietverhältnis; mit baseVersion
// des Mietverhältnisses und AuditLog.

import { z } from "zod";
import { formatiereDatum } from "@/lib/datum";
import { leseEuro } from "@/lib/geld";
import { kontoBeginn } from "@/lib/mietkonto/forderungen";
import { monatsErster } from "@/lib/mietkonto/stufen";
import { VerbotenFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { ladeMietkonten } from "@/server/mietkonto/laden";
import { ladeMvImBestand, MV_UNBEKANNT } from "@/server/mietkonto/mv";
import { pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { datumOpt } from "./schemata";

export const MELDUNG_NUR_MENSCH = "Die Freigabe für Mieter setzt nur ein Mensch in der Web-Oberfläche.";

export const kontoAbSchema = z.object({
  /** leer = ab Mietbeginn (alles zählt) */
  kontoAb: datumOpt(),
  /** positiv = Rückstand zu Beginn, negativ = Guthaben; leer = 0 */
  anfangssaldo: z
    .string()
    .trim()
    .max(30)
    .nullish()
    .transform((s, ctx) => {
      if (!s) return 0;
      const negativ = /^[-−]/.test(s);
      const cent = leseEuro(s.replace(/^[-−+]\s*/, ""));
      if (cent === null) {
        ctx.addIssue({ code: "custom", message: "Bitte einen Betrag wie 120 oder −50,00 angeben." });
        return z.NEVER;
      }
      return negativ ? -cent : cent;
    }),
});

/** Monatserster des Kontobeginns, nie vor dem Monat des Mietbeginns. */
function normalisiereKontoAb(mv: { beginn: Date }, kontoAb: Date | null): Date | null {
  if (!kontoAb) return null;
  const ab = kontoBeginn({ beginn: mv.beginn, kontoAb });
  return ab.getTime() <= monatsErster(mv.beginn).getTime() ? null : ab;
}

/**
 * Was sich am Saldo ändert, wenn das Konto ab dem Datum geführt wird (für die Rückfrage). Ändert nichts.
 * `kontoAb` = Monatserster (vor oder im Monat des Mietbeginns: null, alles zählt).
 */
export async function vorschauKontoAb(akteur: Akteur, mietverhaeltnisId: string, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const d = pruefe(kontoAbSchema, eingabe);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "aendern", MV_UNBEKANNT);
  const mv = await ladeMvImBestand(db, mietverhaeltnisId);
  const kontoAb = normalisiereKontoAb(mv, d.kontoAb);
  const anfangssaldoCent = kontoAb ? d.anfangssaldo : 0;
  const [vorher, nachher] = await Promise.all([
    ladeMietkonten([mietverhaeltnisId]).then((m) => m.get(mietverhaeltnisId)!),
    ladeMietkonten([mietverhaeltnisId], { abweichend: { kontoAb, anfangssaldoCent } }).then((m) => m.get(mietverhaeltnisId)!),
  ]);
  return {
    kontoAb,
    anfangssaldoCent,
    vorher: { saldoCent: vorher.saldoCent, rueckstandCent: vorher.rueckstandCent },
    nachher: { saldoCent: nachher.saldoCent, rueckstandCent: nachher.rueckstandCent },
    entfallendeForderungen: vorher.posten.filter((p) => !nachher.posten.some((n) => n.schluessel === p.schluessel)).length,
  };
}

/** Setzt „Konto geführt ab“ und den Anfangssaldo (mit baseVersion des Mietverhältnisses). */
export async function setzeKontoAb(akteur: Akteur, mietverhaeltnisId: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(kontoAbSchema, eingabe);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "aendern", MV_UNBEKANNT);
  const vorher = (await ladeMietkonten([mietverhaeltnisId])).get(mietverhaeltnisId);
  return db.$transaction(async (tx) => {
    const mv = await ladeMvImBestand(tx, mietverhaeltnisId);
    const kontoAb = normalisiereKontoAb(mv, d.kontoAb);
    const anfang = kontoAb ? d.anfangssaldo : 0;
    const { count } = await tx.mietverhaeltnis.updateMany({
      where: { id: mietverhaeltnisId, version },
      data: { kontoAb, kontoAnfangssaldoCent: anfang, version: { increment: 1 } },
    });
    await pruefeAktualisiert(count, () => tx.mietverhaeltnis.findUnique({ where: { id: mietverhaeltnisId } }), MV_UNBEKANNT);
    await auditEintrag(tx, akteur, "konto-ab", "Mietverhaeltnis", mietverhaeltnisId, {
      kontoAb: kontoAb ? formatiereDatum(kontoAb) : null,
      vorherKontoAb: mv.kontoAb ? formatiereDatum(mv.kontoAb) : null,
      anfangssaldoCent: anfang,
      saldoVorherCent: vorher?.saldoCent ?? null,
    });
    return tx.mietverhaeltnis.findUniqueOrThrow({ where: { id: mietverhaeltnisId } });
  });
}

// ---------------------------------------------------------------------------
// Freigabe für den Mieterbereich
// ---------------------------------------------------------------------------

/** „Mietkonto für Mieter sichtbar“ (Vorgabe aus). Nur ein Mensch über die Web-Sitzung. */
export async function setzeMietkontoFuerMieter(akteur: Akteur, mietverhaeltnisId: string, baseVersion: unknown, sichtbar: boolean) {
  verlangeSchreiben(akteur);
  if (akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_NUR_MENSCH);
  const version = pruefeVersion(baseVersion);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "aendern", MV_UNBEKANNT);
  return db.$transaction(async (tx) => {
    await ladeMvImBestand(tx, mietverhaeltnisId);
    const { count } = await tx.mietverhaeltnis.updateMany({
      where: { id: mietverhaeltnisId, version },
      data: { mietkontoFuerMieter: sichtbar, version: { increment: 1 } },
    });
    await pruefeAktualisiert(count, () => tx.mietverhaeltnis.findUnique({ where: { id: mietverhaeltnisId } }), MV_UNBEKANNT);
    await auditEintrag(tx, akteur, "mietkonto-fuer-mieter", "Mietverhaeltnis", mietverhaeltnisId, { sichtbar });
    return tx.mietverhaeltnis.findUniqueOrThrow({ where: { id: mietverhaeltnisId } });
  });
}
