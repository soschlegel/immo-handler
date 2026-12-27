// Gemeinsames aller Entwürfe (Pakete „mailversand“, „pdfversand“): Voraussetzungen, Versandweg, Anhangsgrenzen, Anlegen mit AuditLog. Rechte am
// Bezug prüft der Dienst. Nur für mail-entwuerfe.ts und mail-entwuerfe-dokumente.ts; Worker, REST und MCP laden diese Datei nie (mail-wege.test.ts).

import type { Prisma } from "@/generated/prisma/client";
import { MAX_ANHAENGE, MAX_ANHANG_BYTES, type MailArt } from "@/lib/mail/regeln";
import { RegelFehler } from "@/server/access/fehler";
import { verlangeSchreiben, verlangeWeb } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { ladeWegwahl, OHNE_BEZUG, ortDerMail, type MailBezug, type Wegwahl } from "./weg";

export const MELDUNG_ZU_GROSS = "Die Anhänge sind zusammen größer als 15 MB. Viele Anbieter nehmen so große E-Mails nicht an.";

export function beginne(akteur: Akteur) {
  verlangeWeb(akteur);
  verlangeSchreiben(akteur);
}

/** Entwürfe gibt es nur mit einem nutzbaren Versandweg; sonst sammelten sich Texte, die niemand senden kann. Vorbelegung: weg.ts, Regel 4. */
export async function verlangeWegwahl(akteur: Akteur, bezug: Partial<MailBezug>): Promise<Wegwahl> {
  const wahl = await ladeWegwahl(akteur, await ortDerMail({ ...OHNE_BEZUG, ...bezug }));
  if (wahl.grund) throw new RegelFehler(wahl.grund);
  return wahl;
}

type Neu = Omit<Prisma.AusgehendeMailUncheckedCreateInput, "anhaenge" | "status" | "erstelltVonId">;
type NeuerAnhang = { dokumentId?: string; schadenFotoId?: string; interessentSchreibenId?: string; name: string; mimeTyp: string; groesse: number };

export function pruefeAnhaenge(liste: readonly { groesse: number }[]) {
  if (liste.length > MAX_ANHAENGE) throw new RegelFehler(`Höchstens ${MAX_ANHAENGE} Anhänge.`);
  if (liste.reduce((s, a) => s + a.groesse, 0) > MAX_ANHANG_BYTES) throw new RegelFehler(MELDUNG_ZU_GROSS);
}

export async function legeEntwurfAn(tx: Tx, akteur: Akteur, daten: Neu, anhaenge: NeuerAnhang[]) {
  pruefeAnhaenge(anhaenge);
  const m = await tx.ausgehendeMail.create({
    data: { ...daten, erstelltVonId: akteur.nutzer.id, anhaenge: { create: anhaenge.map((a, reihenfolge) => ({ ...a, reihenfolge })) } },
    select: { id: true },
  });
  await auditEintrag(tx, akteur, "anlegen", "AusgehendeMail", m.id, { art: daten.art, anhaenge: anhaenge.length });
  return m;
}

/** Doppelklick und zweiter Aufruf: Der eigene offene Entwurf zum selben Bezug öffnet sich wieder, statt sich zu verdoppeln. */
export const offenerEntwurf = (tx: Tx | typeof db, akteur: Akteur, art: MailArt, bezug: Prisma.AusgehendeMailWhereInput) =>
  tx.ausgehendeMail.findFirst({ where: { art, status: "ENTWURF", erstelltVonId: akteur.nutzer.id, ...bezug }, select: { id: true }, orderBy: { erstelltAm: "desc" } });
