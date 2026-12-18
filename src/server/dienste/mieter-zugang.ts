// Mieter-Zugang verwalten (Paket „Mieterzugang“): Einladungslink erzeugen, Passwort zurücksetzen (= neuer Link),
// sperren, entsperren, entfernen. Nur ADMIN über die Web-Sitzung. Es wird keine E-Mail verschickt; der Link geht
// genau einmal an die anlegende Person zurück und steht weder im AuditLog noch in Logs.

import { NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { verlangeVerwalten } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { EINLADUNG_GUELTIG_MS, einladungsPfad, erzeugeEinladungsToken } from "@/server/anmeldung/einladungs-token";
import { normalisiereEmail } from "@/server/anmeldung/freischaltung";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { adminEmails } from "@/server/umgebung";

const UNBEKANNT = "Diesen Mieter gibt es nicht.";

export type ZugangsArt = "kein" | "einladung" | "aktiv" | "gesperrt";

export interface ZugangsStatus {
  mieterId: string;
  art: ZugangsArt;
  /** Ablauf eines offenen Links (bei „aktiv“: offener Link zum Zurücksetzen des Passworts). */
  linkBis: Date | null;
  seit: Date | null;
}

/**
 * Prüft, ob eine Adresse für einen Mieter-Zugang in Frage kommt: nicht in ADMIN_EMAILS, keine Einladung als
 * Verwalter, kein Nutzer mit einer Verwalter-Rolle. Liefert die Meldung oder null.
 */
export async function adresseFuerMieterGesperrt(tx: Tx | typeof db, email: string): Promise<string | null> {
  const adresse = normalisiereEmail(email);
  const meldung = "Diese Adresse gehört zu einem Verwalter-Konto und kann keinen Mieter-Zugang bekommen.";
  if (adminEmails().includes(adresse)) return meldung;
  if (await tx.einladung.findUnique({ where: { email: adresse }, select: { id: true } })) return meldung;
  const verwalter = await tx.user.count({
    where: { email: { equals: adresse, mode: "insensitive" }, rolle: { not: "MIETER" } },
  });
  return verwalter > 0 ? meldung : null;
}

/** Zugangsstand je Mieter eines Mietverhältnisses (für die Seite des Mietverhältnisses). */
export async function listeZugaenge(akteur: Akteur, mietverhaeltnisId: string): Promise<ZugangsStatus[]> {
  verlangeVerwalten(akteur);
  const jetzt = new Date();
  const mieter = await db.mieter.findMany({
    where: { mietverhaeltnisId },
    select: {
      id: true,
      zugang: { select: { erstelltAm: true, gesperrtAm: true } },
      einladungen: {
        where: { eingeloestAm: null, laeuftAbAm: { gt: jetzt } },
        select: { laeuftAbAm: true },
        orderBy: { erstelltAm: "desc" },
        take: 1,
      },
    },
  });
  return mieter.map((m) => {
    const linkBis = m.einladungen[0]?.laeuftAbAm ?? null;
    if (m.zugang?.gesperrtAm) return { mieterId: m.id, art: "gesperrt", linkBis: null, seit: m.zugang.gesperrtAm };
    if (m.zugang) return { mieterId: m.id, art: "aktiv", linkBis, seit: m.zugang.erstelltAm };
    if (linkBis) return { mieterId: m.id, art: "einladung", linkBis, seit: null };
    return { mieterId: m.id, art: "kein", linkBis: null, seit: null };
  });
}

async function sperreMieter(tx: Tx, mieterId: string) {
  await tx.$queryRaw`SELECT id FROM "Mieter" WHERE id = ${mieterId} FOR UPDATE`;
  const m = await tx.mieter.findUnique({
    where: { id: mieterId },
    select: {
      id: true,
      name: true,
      email: true,
      mietverhaeltnisId: true,
      zugang: { select: { id: true, userId: true, gesperrtAm: true } },
    },
  });
  if (!m) throw new NichtGefundenFehler(UNBEKANNT);
  return m;
}

/**
 * Erzeugt einen Einladungslink (bei bestehendem Zugang: Link zum Zurücksetzen des Passworts). Ältere, nicht
 * eingelöste Links des Mieters werden ungültig. Rückgabe enthält den Pfad mit Token genau dieses eine Mal.
 */
export async function erzeugeMieterEinladung(akteur: Akteur, mieterId: string) {
  verlangeVerwalten(akteur);
  const { token, hash } = erzeugeEinladungsToken();
  return db.$transaction(async (tx) => {
    const m = await sperreMieter(tx, mieterId);
    if (!m.email) throw new RegelFehler("Für einen Zugang braucht der Mieter eine E-Mail-Adresse. Bitte zuerst eintragen.");
    if (m.zugang?.gesperrtAm) throw new RegelFehler("Der Zugang ist gesperrt. Bitte zuerst entsperren.");
    const email = normalisiereEmail(m.email);
    const gesperrt = await adresseFuerMieterGesperrt(tx, email);
    if (gesperrt) throw new RegelFehler(gesperrt);

    await tx.mieterEinladung.deleteMany({ where: { mieterId, eingeloestAm: null } });
    const laeuftAbAm = new Date(Date.now() + EINLADUNG_GUELTIG_MS);
    const e = await tx.mieterEinladung.create({
      data: { mieterId, tokenHash: hash, laeuftAbAm, erstelltVonId: akteur.nutzer.id },
    });
    await auditEintrag(tx, akteur, m.zugang ? "passwort-zuruecksetzen" : "zugang-einladen", "Mieter", m.id, {
      einladungId: e.id,
      email,
      mietverhaeltnisId: m.mietverhaeltnisId,
      laeuftAbAm: laeuftAbAm.toISOString(),
    });
    return { pfad: einladungsPfad(token), laeuftAbAm, email };
  });
}

/** Sperrt den Zugang: alle Sitzungen des Nutzers enden sofort, offene Links werden ungültig. */
export async function sperreMieterZugang(akteur: Akteur, mieterId: string) {
  verlangeVerwalten(akteur);
  return db.$transaction(async (tx) => {
    const m = await sperreMieter(tx, mieterId);
    if (!m.zugang) throw new RegelFehler("Dieser Mieter hat keinen Zugang.");
    await tx.mieterEinladung.deleteMany({ where: { mieterId, eingeloestAm: null } });
    if (m.zugang.gesperrtAm) return { sitzungen: 0 };
    await tx.mieterZugang.update({ where: { id: m.zugang.id }, data: { gesperrtAm: new Date() } });
    const sitzungen = await tx.session.deleteMany({ where: { userId: m.zugang.userId } });
    await auditEintrag(tx, akteur, "zugang-sperren", "Mieter", m.id, {
      mietverhaeltnisId: m.mietverhaeltnisId,
      beendeteSitzungen: sitzungen.count,
    });
    return { sitzungen: sitzungen.count };
  });
}

export async function entsperreMieterZugang(akteur: Akteur, mieterId: string) {
  verlangeVerwalten(akteur);
  return db.$transaction(async (tx) => {
    const m = await sperreMieter(tx, mieterId);
    if (!m.zugang) throw new RegelFehler("Dieser Mieter hat keinen Zugang.");
    if (!m.zugang.gesperrtAm) return;
    if (m.email) {
      const gesperrt = await adresseFuerMieterGesperrt(tx, m.email);
      if (gesperrt) throw new RegelFehler(gesperrt);
    }
    await tx.mieterZugang.update({ where: { id: m.zugang.id }, data: { gesperrtAm: null } });
    await auditEintrag(tx, akteur, "zugang-entsperren", "Mieter", m.id, { mietverhaeltnisId: m.mietverhaeltnisId });
  });
}

/** Entfernt einen gesperrten Zugang (danach lassen sich E-Mail ändern oder ein neuer Zugang anlegen). */
export async function entferneMieterZugang(akteur: Akteur, mieterId: string) {
  verlangeVerwalten(akteur);
  return db.$transaction(async (tx) => {
    const m = await sperreMieter(tx, mieterId);
    if (!m.zugang) throw new RegelFehler("Dieser Mieter hat keinen Zugang.");
    if (!m.zugang.gesperrtAm) throw new RegelFehler("Bitte den Zugang zuerst sperren.");
    await tx.mieterZugang.delete({ where: { id: m.zugang.id } });
    await tx.mieterEinladung.deleteMany({ where: { mieterId } });
    await auditEintrag(tx, akteur, "zugang-entfernen", "Mieter", m.id, { mietverhaeltnisId: m.mietverhaeltnisId });
  });
}
