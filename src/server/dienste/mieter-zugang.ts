// Mieter-Zugang verwalten (Paket „Mieterzugang“): Einladungslink erzeugen, Passwort zurücksetzen (= neuer Link),
// sperren, entsperren, entfernen, zweiten Faktor zurücksetzen. Nur ADMIN über die Web-Sitzung; eingeschränkte Bearbeiter an eigenen Orten
// (Zusatzrecht „Mieter-Zugänge einrichten“, Paket „zugang“). Es wird keine E-Mail verschickt; der Link geht
// genau einmal an die anlegende Person zurück und steht weder im AuditLog noch in Logs.

import { NichtGefundenFehler, RegelFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { istEingeschraenkt, ladeSicht, sichtFuerNutzer, verlangeZusatzrecht, type Bereich } from "@/server/access/sicht";
import { EINLADUNG_GUELTIG_MS, einladungsPfad, erzeugeEinladungsToken } from "@/server/anmeldung/einladungs-token";
import { normalisiereEmail } from "@/server/anmeldung/freischaltung";
import { mieterAdresse } from "@/lib/mieter-image";
import { auditEintrag, systemEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { loescheMieterAbosInTx } from "@/server/erinnerungen/abos";
import { adminEmails } from "@/server/umgebung";

const UNBEKANNT = "Diesen Mieter gibt es nicht.";

export type ZugangsArt = "kein" | "einladung" | "aktiv" | "gesperrt";

export interface ZugangsStatus {
  mieterId: string;
  art: ZugangsArt;
  /** Ablauf eines offenen Links (bei „aktiv“: offener Link zum Zurücksetzen des Passworts). */
  linkBis: Date | null;
  seit: Date | null;
  /** Der Mieter hat einen zweiten Faktor eingerichtet (nur bei bestehendem Zugang). */
  zweiterFaktor: boolean;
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

/** Zusatzrecht am Mietverhältnis des Mieters (uneingeschränkt: nur ADMIN über die Web-Sitzung). */
async function verlangeMieterRecht(akteur: Akteur, mieterId: string) {
  if (!istEingeschraenkt(akteur)) return verlangeZusatzrecht(akteur, {});
  const m = await db.mieter.findUnique({ where: { id: mieterId }, select: { mietverhaeltnisId: true } });
  await verlangeZusatzrecht(akteur, m ?? {}, UNBEKANNT);
}

/**
 * Eingeschränkte Sicht: Ein Link (Einladung oder Passwort zurücksetzen) setzt das Passwort des Kontos zu dieser Adresse.
 * Hat das Konto Zugänge zu Mietverhältnissen außerhalb der eigenen Orte, erzeugt den Link nur ein Administrator –
 * sonst ließe sich über eine geänderte Mieter-Adresse ein fremdes Mieter-Konto übernehmen.
 */
async function verlangeKeineFremdenZugaenge(tx: Tx, akteur: Akteur, email: string, wer = "Den Link erzeugt ein Administrator.") {
  const b = (await ladeSicht(akteur)).bereich;
  if (!b) return;
  if (await hatFremdeZugaenge(tx, b, email)) {
    throw new RegelFehler(`Zu dieser Adresse gibt es ein Mieter-Konto mit weiteren Zugängen. ${wer}`);
  }
}

/** Hat das Mieter-Konto zu dieser Adresse Zugänge außerhalb der Orte mit Zusatzrecht des Bereichs? */
async function hatFremdeZugaenge(tx: Tx | typeof db, b: Bereich, email: string): Promise<boolean> {
  const fremd = await tx.mieterZugang.count({
    where: {
      user: { email: { equals: email, mode: "insensitive" } },
      mieter: { mietverhaeltnis: { wohnungId: { notIn: [...b.wohnungen.zusatz] } } },
    },
  });
  return fremd > 0;
}

/**
 * Beim Einlösen (Paket „sicher“, ohne Akteur): Stammt der Link von einer Person mit eingeschränkter Sicht, gilt dieselbe
 * Prüfung wie beim Erzeugen erneut – zum Stand des Einlösens. Der Mieter muss noch in ihrem Bereich mit Zusatzrecht
 * liegen, und das Konto zu dieser Adresse darf keine Zugänge außerhalb haben (es könnte inzwischen welche bekommen
 * haben). true = Link darf nicht eingelöst werden (der Aufrufer antwortet neutral wie bei einem ungültigen Link).
 */
export async function einladungTrifftFremdes(tx: Tx | typeof db, erstelltVonId: string, mieterId: string, email: string): Promise<boolean> {
  const sicht = await sichtFuerNutzer(erstelltVonId);
  if (!sicht?.bereich) return false;
  const m = await tx.mieter.findUnique({ where: { id: mieterId }, select: { mietverhaeltnis: { select: { wohnungId: true } } } });
  if (!m || !sicht.bereich.wohnungen.zusatz.has(m.mietverhaeltnis.wohnungId)) return true;
  return hatFremdeZugaenge(tx, sicht.bereich, email);
}

/**
 * Nur mit gesetzter Mieter-Adresse, jede Minute im Worker: löscht offene Links, die die Verwaltung beim Einlösen ablehnen würde. Das Mieter-Image
 * kann das nicht selbst prüfen (src/server/anmeldung/mieter-einladung.ts). Liefert die Zahl der gelöschten Links.
 */
export async function raeumeEinladungenAuf(jetzt: Date = new Date()): Promise<number> {
  if (!mieterAdresse()) return 0;
  const offen = await db.mieterEinladung.findMany({
    where: { eingeloestAm: null, laeuftAbAm: { gt: jetzt } },
    select: { id: true, mieterId: true, erstelltVonId: true, mieter: { select: { email: true } } },
  });
  let geloescht = 0;
  for (const e of offen) {
    const email = e.mieter.email && normalisiereEmail(e.mieter.email);
    if (email && !(await adresseFuerMieterGesperrt(db, email)) && !(await einladungTrifftFremdes(db, e.erstelltVonId, e.mieterId, email))) continue;
    await db.$transaction(async (tx) => {
      const { count } = await tx.mieterEinladung.deleteMany({ where: { id: e.id, eingeloestAm: null } });
      if (count > 0) await systemEintrag(tx, "einladung-verworfen", "Mieter", e.mieterId, { einladungId: e.id });
      geloescht += count;
    });
  }
  return geloescht;
}

/** Zugangsstand je Mieter eines Mietverhältnisses (für die Seite des Mietverhältnisses). */
export async function listeZugaenge(akteur: Akteur, mietverhaeltnisId: string): Promise<ZugangsStatus[]> {
  await verlangeZusatzrecht(akteur, { mietverhaeltnisId }, "Dieses Mietverhältnis gibt es nicht.");
  const jetzt = new Date();
  const mieter = await db.mieter.findMany({
    where: { mietverhaeltnisId },
    select: {
      id: true,
      zugang: { select: { erstelltAm: true, gesperrtAm: true, user: { select: { totpAktivSeit: true } } } },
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
    const zweiterFaktor = Boolean(m.zugang?.user.totpAktivSeit);
    if (m.zugang?.gesperrtAm) return { mieterId: m.id, art: "gesperrt", linkBis: null, seit: m.zugang.gesperrtAm, zweiterFaktor };
    if (m.zugang) return { mieterId: m.id, art: "aktiv", linkBis, seit: m.zugang.erstelltAm, zweiterFaktor };
    if (linkBis) return { mieterId: m.id, art: "einladung", linkBis, seit: null, zweiterFaktor: false };
    return { mieterId: m.id, art: "kein", linkBis: null, seit: null, zweiterFaktor: false };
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
 * Entfernt den zweiten Faktor eines Mieter-Kontos (Entscheidung des Eigentümers vom 18.12.2026): TOTP-Geheimnis
 * und Wiederherstellungscodes löschen, alle Sitzungen beenden. Nur in der Transaktion von
 * `erzeugeMieterEinladung` (Passwort zurücksetzen) und `setzeZweitenFaktorZurueck`, nie für Verwalter-Konten. AuditLog ohne Geheimnisse.
 */
async function entferneZweitenFaktor(tx: Tx, akteur: Akteur, mieterId: string, userId: string) {
  const u = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { rolle: true, totpAktivSeit: true } });
  if (u.rolle !== "MIETER") throw new VerbotenFehler("Den zweiten Faktor kann ein Administrator nur bei Mieter-Konten entfernen.");
  if (!u.totpAktivSeit) throw new RegelFehler("Dieser Mieter hat keinen zweiten Faktor eingerichtet.");
  await tx.user.update({
    where: { id: userId },
    data: { totpAktivSeit: null, totpGeheimnisVerschluesselt: null, totpLetzterSchritt: null },
  });
  const codes = await tx.wiederherstellungsCode.deleteMany({ where: { userId } });
  const sitzungen = await tx.session.deleteMany({ where: { userId } });
  await auditEintrag(tx, akteur, "zweiter-faktor-entfernen", "Mieter", mieterId, {
    userId,
    geloeschteCodes: codes.count,
    beendeteSitzungen: sitzungen.count,
  });
}

/**
 * Erzeugt einen Einladungslink (bei bestehendem Zugang: Link zum Zurücksetzen des Passworts). Ältere, nicht
 * eingelöste Links des Mieters werden ungültig. Rückgabe enthält den Pfad mit Token genau dieses eine Mal.
 * Mit `zweitenFaktorEntfernen` (nur beim Zurücksetzen eines bestehenden Zugangs) wird in derselben Transaktion
 * der zweite Faktor des Mieter-Kontos entfernt.
 */
export async function erzeugeMieterEinladung(
  akteur: Akteur,
  mieterId: string,
  optionen: { zweitenFaktorEntfernen?: boolean } = {},
) {
  await verlangeMieterRecht(akteur, mieterId);
  const { token, hash } = erzeugeEinladungsToken();
  return db.$transaction(async (tx) => {
    const m = await sperreMieter(tx, mieterId);
    if (!m.email) throw new RegelFehler("Für einen Zugang braucht der Mieter eine E-Mail-Adresse. Bitte zuerst eintragen.");
    if (m.zugang?.gesperrtAm) throw new RegelFehler("Der Zugang ist gesperrt. Bitte zuerst entsperren.");
    const email = normalisiereEmail(m.email);
    const gesperrt = await adresseFuerMieterGesperrt(tx, email);
    if (gesperrt) throw new RegelFehler(gesperrt);
    await verlangeKeineFremdenZugaenge(tx, akteur, email);
    if (optionen.zweitenFaktorEntfernen) {
      if (!m.zugang) throw new RegelFehler("Der zweite Faktor lässt sich nur bei einem bestehenden Zugang entfernen.");
      await entferneZweitenFaktor(tx, akteur, m.id, m.zugang.userId);
    }

    await tx.mieterEinladung.deleteMany({ where: { mieterId, eingeloestAm: null } });
    const laeuftAbAm = new Date(Date.now() + EINLADUNG_GUELTIG_MS);
    // Für das Mieter-Image, das den Bereich der anlegenden Person nicht kennt (src/server/anmeldung/mieter-einladung.ts)
    const zugaenge = await tx.mieterZugang.findMany({ where: { user: { email: { equals: email, mode: "insensitive" } } }, select: { id: true } });
    const e = await tx.mieterEinladung.create({
      data: { mieterId, tokenHash: hash, laeuftAbAm, erstelltVonId: akteur.nutzer.id, eingeschraenktErstellt: istEingeschraenkt(akteur), bekannteZugaenge: zugaenge.map((z) => z.id) },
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

/**
 * Setzt nur den zweiten Faktor zurück (Paket „luecken2“); Passwort und Zugang bleiben. Danach meldet sich der Mieter mit seinem Passwort an und
 * richtet den Faktor unter „Konto“ neu ein, wenn er möchte. Alle Sitzungen und die Mitteilungen aufs Gerät enden wie beim Sperren.
 * Nur in der Web-Oberfläche, nicht über REST oder MCP.
 */
export async function setzeZweitenFaktorZurueck(akteur: Akteur, mieterId: string) {
  await verlangeMieterRecht(akteur, mieterId);
  return db.$transaction(async (tx) => {
    const m = await sperreMieter(tx, mieterId);
    if (!m.zugang) throw new RegelFehler("Dieser Mieter hat keinen Zugang.");
    const { email } = await tx.user.findUniqueOrThrow({ where: { id: m.zugang.userId }, select: { email: true } });
    // Das Konto kann weitere Mietverhältnisse haben; wer nur einzelne Objekte sieht, schwächt nicht die Anmeldung für fremde.
    await verlangeKeineFremdenZugaenge(tx, akteur, email, "Den zweiten Faktor setzt ein Administrator zurück.");
    await entferneZweitenFaktor(tx, akteur, m.id, m.zugang.userId);
    await loescheMieterAbosInTx(tx, m.zugang.userId);
  });
}

/** Sperrt den Zugang: alle Sitzungen des Nutzers und seine Mitteilungen aufs Gerät enden sofort, offene Links werden ungültig. */
export async function sperreMieterZugang(akteur: Akteur, mieterId: string) {
  await verlangeMieterRecht(akteur, mieterId);
  return db.$transaction(async (tx) => {
    const m = await sperreMieter(tx, mieterId);
    if (!m.zugang) throw new RegelFehler("Dieser Mieter hat keinen Zugang.");
    await tx.mieterEinladung.deleteMany({ where: { mieterId, eingeloestAm: null } });
    if (m.zugang.gesperrtAm) return { sitzungen: 0 };
    await tx.mieterZugang.update({ where: { id: m.zugang.id }, data: { gesperrtAm: new Date() } });
    const sitzungen = await tx.session.deleteMany({ where: { userId: m.zugang.userId } });
    const geraete = await loescheMieterAbosInTx(tx, m.zugang.userId);
    await auditEintrag(tx, akteur, "zugang-sperren", "Mieter", m.id, {
      mietverhaeltnisId: m.mietverhaeltnisId,
      beendeteSitzungen: sitzungen.count,
      abgemeldeteGeraete: geraete,
    });
    return { sitzungen: sitzungen.count };
  });
}

export async function entsperreMieterZugang(akteur: Akteur, mieterId: string) {
  await verlangeMieterRecht(akteur, mieterId);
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
  await verlangeMieterRecht(akteur, mieterId);
  return db.$transaction(async (tx) => {
    const m = await sperreMieter(tx, mieterId);
    if (!m.zugang) throw new RegelFehler("Dieser Mieter hat keinen Zugang.");
    if (!m.zugang.gesperrtAm) throw new RegelFehler("Bitte den Zugang zuerst sperren.");
    await tx.mieterZugang.delete({ where: { id: m.zugang.id } });
    await tx.mieterEinladung.deleteMany({ where: { mieterId } });
    await auditEintrag(tx, akteur, "zugang-entfernen", "Mieter", m.id, { mietverhaeltnisId: m.mietverhaeltnisId });
  });
}
