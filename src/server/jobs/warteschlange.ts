// Warteschlange in Postgres (Tabelle Job). Abholen mit FOR UPDATE SKIP LOCKED, Sperre mit Ablauf,
// Wiederholung mit wachsendem Abstand.

import type { Prisma } from "@/generated/prisma/client";
import { db, type Tx } from "@/server/db";
import { MAX_VERSUCHE, SPERRDAUER_MS, wartezeitNachVersuch, wartezeitZurueckgestellt, weitererVersuch } from "./abstand";
import type { AbgeholterJob } from "./registry";

export const JOB_TEXT_AUSLESEN = "text-auslesen";
export const JOB_KI_AUSWERTUNG = "ki-auswertung";
export const JOB_TEXTERKENNUNG = "texterkennung";
/** Paket „kauf2“: Exposé auslesen bzw. Vergleichsmiete aus einem Mietspiegel (Objekt = Id des Vorschlags). */
export const JOB_EXPOSE_AUSLESEN = "expose-auslesen";
export const JOB_VERGLEICHSMIETE = "vergleichsmiete-vorschlagen";
/** Paket „kauf3“: Zustand der Bauteile vorschlagen, WEG-Unterlagen auf Warnzeichen prüfen */
export const JOB_SANIERUNG_VORSCHLAG = "sanierung-vorschlagen";
export const JOB_WEG_PRUEFUNG = "weg-pruefen";
/** Paket „mieteradresse“: Datei ohne Verweis entfernen, vorgemerkt vom Eingang der Mieter (Objekt = SHA-256) */
export const JOB_DATEI_AUFRAEUMEN = "datei-aufraeumen";

/** Nutzlast aller Jobs: `objekt` ist die Id des Objekts, auf das sich der Job bezieht. */
export interface JobNutzlast {
  objekt: string;
  [schluessel: string]: Prisma.InputJsonValue;
}

/**
 * Legt einen Job an, falls für denselben Typ und dasselbe Objekt noch keiner offen ist oder läuft.
 * In der Transaktion des auslösenden Dienstes aufrufen. `vorrang`: vor allen wartenden Jobs. Gibt die Id des neuen oder vorhandenen Jobs zurück.
 */
export async function legeJobAn(tx: Tx, typ: string, nutzlast: JobNutzlast, vorrang = false): Promise<{ id: string; neu: boolean }> {
  // Gleichzeitige Anlagen für dasselbe Objekt nacheinander (bis Transaktionsende).
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`job:${typ}:${nutzlast.objekt}`}))`;
  const offen = await tx.job.findFirst({
    where: { typ, status: { in: ["OFFEN", "LAEUFT"] }, nutzlast: { path: ["objekt"], equals: nutzlast.objekt } },
    select: { id: true },
  });
  if (offen) return { id: offen.id, neu: false };
  const job = await tx.job.create({ data: { typ, nutzlast, ...(vorrang ? { naechsterVersuchAm: new Date(0) } : {}) }, select: { id: true } });
  return { id: job.id, neu: true };
}

/**
 * Holt den nächsten fälligen Job und sperrt ihn: offene Jobs mit erreichtem Termin oder laufende Jobs,
 * deren Sperre abgelaufen ist (Worker abgestürzt). Zählt den Versuch hoch. Null, wenn nichts zu tun ist.
 */
export async function holeNaechstenJob(sperrdauerMs = SPERRDAUER_MS): Promise<AbgeholterJob | null> {
  const zeilen = await db.$queryRaw<AbgeholterJob[]>`
    UPDATE "Job" SET
      status = 'LAEUFT',
      versuche = versuche + 1,
      "gesperrtBis" = now() + make_interval(secs => ${sperrdauerMs / 1000}),
      "geaendertAm" = now()
    WHERE id = (
      SELECT id FROM "Job"
      WHERE (status = 'OFFEN' AND "naechsterVersuchAm" <= now())
         OR (status = 'LAEUFT' AND "gesperrtBis" < now())
      ORDER BY "naechsterVersuchAm", "erstelltAm"
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    )
    RETURNING id, typ, nutzlast, versuche, "erstelltAm"`;
  return zeilen[0] ?? null;
}

export async function schliesseJobAb(id: string): Promise<void> {
  await db.job.update({ where: { id }, data: { status: "FERTIG", gesperrtBis: null, fehler: null } });
}

/**
 * Vermerkt einen Fehlschlag. Mit `endgueltig` oder nach dem letzten Versuch → FEHLER (Rückgabe true),
 * sonst wieder OFFEN mit späterem Termin.
 */
export async function vermerkeFehlschlag(job: AbgeholterJob, meldung: string, endgueltig: boolean): Promise<boolean> {
  const text = meldung.slice(0, 2000);
  if (endgueltig || !weitererVersuch(job.versuche)) {
    await db.job.update({ where: { id: job.id }, data: { status: "FEHLER", gesperrtBis: null, fehler: text } });
    return true;
  }
  await db.job.update({
    where: { id: job.id },
    data: {
      status: "OFFEN",
      gesperrtBis: null,
      fehler: text,
      naechsterVersuchAm: new Date(Date.now() + wartezeitNachVersuch(job.versuche)),
    },
  });
  return false;
}

/** Meldung, wenn ein zurückgestellter Job nach 24 h aufgegeben wird. */
export function aufgegebenMeldung(meldung: string): string {
  return `Seit über 24 Stunden nicht erreichbar – aufgegeben. Zuletzt: ${meldung}`.slice(0, 2000);
}

/**
 * Stellt einen Job zurück, ohne einen Versuch zu verbrauchen (Gegenstelle nicht erreichbar): wieder OFFEN,
 * Versuchszähler zurückgesetzt, späterer Termin. Nach 24 h ab dem Anlegen → FEHLER (Rückgabe true).
 */
export async function stelleJobZurueck(job: AbgeholterJob, meldung: string, jetzt = new Date()): Promise<boolean> {
  const warte = wartezeitZurueckgestellt(jetzt.getTime() - new Date(job.erstelltAm).getTime());
  if (warte === null) {
    const text = aufgegebenMeldung(meldung);
    await db.job.update({ where: { id: job.id }, data: { status: "FEHLER", gesperrtBis: null, fehler: text } });
    return true;
  }
  const naechster = new Date(jetzt.getTime() + warte);
  const uhrzeit = naechster.toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
  await db.job.update({
    where: { id: job.id },
    data: {
      status: "OFFEN",
      gesperrtBis: null,
      versuche: Math.max(0, job.versuche - 1),
      fehler: `${meldung} Neuer Versuch gegen ${uhrzeit} Uhr.`.slice(0, 2000),
      naechsterVersuchAm: naechster,
    },
  });
  return false;
}

export { MAX_VERSUCHE };
