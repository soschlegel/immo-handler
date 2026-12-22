// Mietkonto schreiben (Paket „mietkonto“): Mietzahlung in einer Eingabe und Monats-Anpassung („Konto geführt ab“
// und die Freigabe für den Mieterbereich: `mietkonto-altbestand.ts`). Rechte wie Buchungen am Mietverhältnis (ab EDITOR im Bereich,
// auch per Schreib-Key); Anpassung löschen als Unterangabe; die Freigabe für Mieter setzt nur ein Mensch über die
// Web-Sitzung. Jede Änderung mit AuditLog, Änderungen am Mietverhältnis mit baseVersion.

import { z } from "zod";
import { formatiereDatum, leseDatum } from "@/lib/datum";
import { steuerrelevantVorgabe } from "@/lib/finanzen";
import { monatsErster, monatText } from "@/lib/mietkonto/stufen";
import { teileMietzahlungAm } from "@/lib/mietkonto/zahlung";
import { EingabeFehler, NichtGefundenFehler } from "@/server/access/fehler";
import { verlangeSchreiben, verlangeUnterangabeLoeschen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { ladeMvImBestand, MV_UNBEKANNT } from "@/server/mietkonto/mv";
import { istDoppelt, pruefe, pruefeAktualisiert, pruefeVersion } from "./gemeinsam";
import { datumPflicht, euroPflicht, optText, pflichtText } from "./schemata";

const ANPASSUNG_UNBEKANNT = "Diese Anpassung gibt es nicht.";

// ---------------------------------------------------------------------------
// Mietzahlung
// ---------------------------------------------------------------------------

export const mietzahlungSchema = z.object({
  datum: datumPflicht("Bitte das Datum der Zahlung angeben."),
  betrag: euroPflicht("Bitte den Betrag angeben.").refine((c) => c > 0, "Der Betrag muss größer als 0 sein."),
  beschreibung: optText(500),
});

/**
 * Mietzahlung (Regel 6 des Eigentümers): legt in einer Transaktion Buchungen der Kategorien Miete und
 * Nebenkosten-Vorauszahlung an der Einheit mit diesem Mietverhältnis an, aufgeteilt nach der am Zahlungsdatum gültigen
 * Stufe (`teileMietzahlung`: erst Miete, dann Vorauszahlung, Überschuss als Miete). Steuerrelevant wie die Vorgabe.
 */
export async function erfasseMietzahlung(akteur: Akteur, mietverhaeltnisId: string, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const daten = pruefe(mietzahlungSchema, eingabe);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "aendern", MV_UNBEKANNT);
  return db.$transaction(async (tx) => {
    const mv = await ladeMvImBestand(tx, mietverhaeltnisId);
    const stufen = await tx.mietstufe.findMany({ where: { mietverhaeltnisId } });
    const vorhanden = stufen.length > 0 ? stufen : await ersatzStufe(tx, mietverhaeltnisId);
    const aufteilung = teileMietzahlungAm(daten.betrag, vorhanden, daten.datum);
    const beschreibung = daten.beschreibung ?? "Mietzahlung";
    const teile = [
      { kategorie: "MIETE" as const, betragCent: aufteilung.mieteCent },
      { kategorie: "NEBENKOSTEN_VORAUSZAHLUNG" as const, betragCent: aufteilung.vorauszahlungCent },
    ].filter((t) => t.betragCent > 0);
    const buchungen = [];
    for (const t of teile) {
      const b = await tx.buchung.create({
        data: {
          wohnungId: mv.wohnungId,
          mietverhaeltnisId,
          art: "EINNAHME",
          kategorie: t.kategorie,
          betragCent: t.betragCent,
          datum: daten.datum,
          beschreibung,
          steuerrelevant: steuerrelevantVorgabe(t.kategorie),
        },
      });
      await auditEintrag(tx, akteur, "anlegen", "Buchung", b.id, {
        wohnungId: mv.wohnungId,
        art: b.art,
        kategorie: b.kategorie,
        betragCent: b.betragCent,
        quelle: "mietzahlung",
      });
      buchungen.push(b);
    }
    await auditEintrag(tx, akteur, "mietzahlung", "Mietverhaeltnis", mietverhaeltnisId, {
      datum: formatiereDatum(daten.datum),
      betragCent: daten.betrag,
      mieteCent: aufteilung.mieteCent,
      vorauszahlungCent: aufteilung.vorauszahlungCent,
      buchungen: buchungen.map((b) => b.id),
    });
    return { buchungen, ...aufteilung };
  });
}

async function ersatzStufe(tx: Tx, id: string) {
  const mv = await tx.mietverhaeltnis.findUniqueOrThrow({ where: { id }, select: { beginn: true, kaltmieteCent: true, nebenkostenVorauszahlungCent: true } });
  return [{ gueltigAb: mv.beginn, kaltmieteCent: mv.kaltmieteCent, nebenkostenVorauszahlungCent: mv.nebenkostenVorauszahlungCent }];
}

// ---------------------------------------------------------------------------
// Monats-Anpassung
// ---------------------------------------------------------------------------

/** „JJJJ-MM“ oder ein Datum (JJJJ-MM-TT, TT.MM.JJJJ) → Monatserster. */
function leseMonat(text: string): Date | null {
  const m = /^(\d{4})-(\d{2})$/.exec(text.trim());
  if (m) return leseDatum(`${m[1]}-${m[2]}-01`);
  const d = leseDatum(text);
  return d ? monatsErster(d) : null;
}

export const anpassungSchema = z.object({
  monat: pflichtText("Bitte den Monat angeben.", 20).transform((s, ctx) => {
    const d = leseMonat(s);
    if (!d) {
      ctx.addIssue({ code: "custom", message: "Bitte einen Monat wie 2026-03 angeben." });
      return z.NEVER;
    }
    return d;
  }),
  kaltmiete: euroPflicht("Bitte die Kaltmiete für diesen Monat angeben (auch 0)."),
  nebenkostenVorauszahlung: euroPflicht("Bitte die Vorauszahlung für diesen Monat angeben (auch 0)."),
  grund: pflichtText("Bitte den Grund angeben, z. B. Mietminderung wegen Wasserschaden.", 500),
});

function pruefeMonat(mv: { beginn: Date; ende: Date | null }, monat: Date) {
  const naechster = new Date(Date.UTC(monat.getUTCFullYear(), monat.getUTCMonth() + 1, 1));
  if (naechster.getTime() <= mv.beginn.getTime() || (mv.ende && monat.getTime() > mv.ende.getTime())) {
    throw new EingabeFehler({ monat: `Im ${monatText(monat.getUTCFullYear(), monat.getUTCMonth())} läuft das Mietverhältnis nicht.` });
  }
}

const MELDUNG_ANPASSUNG_DOPPELT = "Für diesen Monat gibt es schon eine Anpassung. Bitte diese ändern.";

/** Abweichender Betrag eines Monats (z. B. Mietminderung). */
export async function legeMonatsAnpassungAn(akteur: Akteur, mietverhaeltnisId: string, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const d = pruefe(anpassungSchema, eingabe);
  await verlangeOrt(akteur, { mietverhaeltnisId }, "aendern", MV_UNBEKANNT);
  try {
    return await db.$transaction(async (tx) => {
      pruefeMonat(await ladeMvImBestand(tx, mietverhaeltnisId), d.monat);
      const a = await tx.mietkontoAnpassung.create({
        data: { mietverhaeltnisId, monat: d.monat, kaltmieteCent: d.kaltmiete, nebenkostenVorauszahlungCent: d.nebenkostenVorauszahlung, grund: d.grund },
      });
      await auditEintrag(tx, akteur, "anlegen", "MietkontoAnpassung", a.id, { mietverhaeltnisId, monat: formatiereDatum(a.monat), kaltmieteCent: a.kaltmieteCent, nebenkostenVorauszahlungCent: a.nebenkostenVorauszahlungCent });
      return a;
    });
  } catch (fehler) {
    if (istDoppelt(fehler)) throw new EingabeFehler({ monat: MELDUNG_ANPASSUNG_DOPPELT });
    throw fehler;
  }
}

export async function aendereMonatsAnpassung(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const version = pruefeVersion(baseVersion);
  const d = pruefe(anpassungSchema, eingabe);
  const alt = await db.mietkontoAnpassung.findUnique({ where: { id }, select: { mietverhaeltnisId: true } });
  if (!alt) throw new NichtGefundenFehler(ANPASSUNG_UNBEKANNT);
  await verlangeOrt(akteur, { mietverhaeltnisId: alt.mietverhaeltnisId }, "aendern", ANPASSUNG_UNBEKANNT);
  try {
    return await db.$transaction(async (tx) => {
      pruefeMonat(await ladeMvImBestand(tx, alt.mietverhaeltnisId), d.monat);
      const { count } = await tx.mietkontoAnpassung.updateMany({
        where: { id, version },
        data: { monat: d.monat, kaltmieteCent: d.kaltmiete, nebenkostenVorauszahlungCent: d.nebenkostenVorauszahlung, grund: d.grund, version: { increment: 1 } },
      });
      await pruefeAktualisiert(count, () => tx.mietkontoAnpassung.findUnique({ where: { id } }), ANPASSUNG_UNBEKANNT);
      await auditEintrag(tx, akteur, "aendern", "MietkontoAnpassung", id, { mietverhaeltnisId: alt.mietverhaeltnisId, monat: formatiereDatum(d.monat), kaltmieteCent: d.kaltmiete, nebenkostenVorauszahlungCent: d.nebenkostenVorauszahlung });
      return tx.mietkontoAnpassung.findUniqueOrThrow({ where: { id } });
    });
  } catch (fehler) {
    if (istDoppelt(fehler)) throw new EingabeFehler({ monat: MELDUNG_ANPASSUNG_DOPPELT });
    throw fehler;
  }
}

/** Anpassung entfernen: der Monat gilt wieder mit dem Betrag aus den Stufen. */
export async function loescheMonatsAnpassung(akteur: Akteur, id: string) {
  verlangeUnterangabeLoeschen(akteur);
  const a = await db.mietkontoAnpassung.findUnique({ where: { id } });
  if (!a) throw new NichtGefundenFehler(ANPASSUNG_UNBEKANNT);
  await verlangeOrt(akteur, { mietverhaeltnisId: a.mietverhaeltnisId }, "aendern", ANPASSUNG_UNBEKANNT);
  await db.$transaction(async (tx) => {
    await tx.mietkontoAnpassung.delete({ where: { id } });
    await auditEintrag(tx, akteur, "loeschen", "MietkontoAnpassung", id, { mietverhaeltnisId: a.mietverhaeltnisId, monat: formatiereDatum(a.monat) });
  });
  return { mietverhaeltnisId: a.mietverhaeltnisId };
}
