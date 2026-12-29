// Eigenes Konto: zweiten Faktor (TOTP) einrichten und abschalten, Passwort ändern (nur Mieter-Konten).
// Für alle angemeldeten Personen, nur über die Web-Sitzung. Geheimnis und Wiederherstellungscodes stehen nie im
// AuditLog; die Codes werden nur als Hash gespeichert und genau einmal angezeigt.

import { renderSVG } from "uqr";
import { EingabeFehler, RegelFehler, VerbotenFehler, ZuVieleAnfragenFehler } from "@/server/access/fehler";
import { verlangeEigeneAnmeldung } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { anmeldeBegrenzung, zweiterFaktorGrenzen, type Versuchsgrenze } from "@/server/anmeldung/begrenzung";
import { hashPasswort, pruefePasswort, pruefePasswortRegeln } from "@/server/anmeldung/passwort";
import {
  ANZAHL_WIEDERHERSTELLUNGSCODES,
  erzeugeTotpGeheimnis,
  erzeugeWiederherstellungsCode,
  hashWiederherstellungsCode,
  otpauthAdresse,
} from "@/server/anmeldung/totp";
import { faktorLesbar, pruefeFaktor, TOTP_ZWECK } from "@/server/anmeldung/zweiter-faktor";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { entschluesseln, verschluesseln } from "@/server/secret-box";

const MELDUNG_CODE = "Der Code stimmt nicht. Bitte den aktuellen Code aus der App eingeben.";

function verlangeSitzung(akteur: Akteur) {
  if (akteur.art !== "sitzung") throw new VerbotenFehler("Das eigene Konto lässt sich nur in der Web-Oberfläche verwalten.");
  verlangeEigeneAnmeldung(akteur);
  return akteur;
}

export interface KontoStand {
  totpAktiv: boolean;
  totpAktivSeit: Date | null;
  /** Laufende Einrichtung: Adresse, QR-Code (SVG) und Geheimnis zum Abtippen. */
  einrichtung: { adresse: string; qrSvg: string; geheimnis: string } | null;
  offeneCodes: number;
  /** eingerichtet, aber mit dem Schlüssel eines anderen Eingangs gespeichert: Codes der App gelten hier nicht (`faktorLesbar`) */
  totpFremd: boolean;
  passwort: boolean;
}

export async function ladeKontoStand(akteur: Akteur): Promise<KontoStand> {
  const a = verlangeSitzung(akteur);
  const u = await db.user.findUniqueOrThrow({
    where: { id: a.nutzer.id },
    select: {
      email: true,
      passwortHash: true,
      totpAktivSeit: true,
      totpGeheimnisVerschluesselt: true,
      _count: { select: { wiederherstellungsCodes: { where: { benutztAm: null } } } },
    },
  });
  let einrichtung: KontoStand["einrichtung"] = null;
  if (!u.totpAktivSeit && u.totpGeheimnisVerschluesselt) {
    try {
      const geheimnis = entschluesseln(u.totpGeheimnisVerschluesselt, TOTP_ZWECK);
      const adresse = otpauthAdresse(geheimnis, u.email);
      einrichtung = { adresse, qrSvg: renderSVG(adresse, { border: 2 }), geheimnis };
    } catch {
      einrichtung = null;
    }
  }
  return {
    totpAktiv: Boolean(u.totpAktivSeit),
    totpAktivSeit: u.totpAktivSeit,
    einrichtung,
    offeneCodes: u._count.wiederherstellungsCodes,
    totpFremd: Boolean(u.totpAktivSeit) && !faktorLesbar(u.totpGeheimnisVerschluesselt),
    passwort: a.nutzer.rolle === "MIETER" && Boolean(u.passwortHash),
  };
}

/** Beginnt die Einrichtung: neues Geheimnis (verschlüsselt) speichern; aktiv wird es erst nach der Bestätigung. */
export async function starteTotpEinrichtung(akteur: Akteur): Promise<void> {
  const a = verlangeSitzung(akteur);
  const geheimnis = erzeugeTotpGeheimnis();
  const { count } = await db.user.updateMany({
    where: { id: a.nutzer.id, totpAktivSeit: null },
    data: { totpGeheimnisVerschluesselt: verschluesseln(geheimnis, TOTP_ZWECK), totpLetzterSchritt: null },
  });
  if (count !== 1) throw new RegelFehler("Der zweite Faktor ist bereits eingerichtet.");
}

/** Bricht eine laufende Einrichtung ab. */
export async function brichTotpEinrichtungAb(akteur: Akteur): Promise<void> {
  const a = verlangeSitzung(akteur);
  await db.user.updateMany({
    where: { id: a.nutzer.id, totpAktivSeit: null },
    data: { totpGeheimnisVerschluesselt: null, totpLetzterSchritt: null },
  });
}

/**
 * Bestätigt die Einrichtung mit einem Code aus der App: TOTP wird aktiv, die aktuelle Sitzung gilt als bestätigt,
 * andere Sitzungen müssen den zweiten Faktor bei der nächsten Anfrage nachweisen. Liefert die
 * Wiederherstellungscodes (nur in dieser Antwort).
 */
export async function bestaetigeTotpEinrichtung(akteur: Akteur, code: string, sessionToken: string | null): Promise<string[]> {
  const a = verlangeSitzung(akteur);
  await verlangeVersuch(zweiterFaktorGrenzen(a.nutzer.rolle).jeNutzer, a.nutzer.id);
  const codes = Array.from({ length: ANZAHL_WIEDERHERSTELLUNGSCODES }, erzeugeWiederherstellungsCode);
  return db.$transaction(async (tx) => {
    const [u] = await tx.$queryRaw<{ totpAktivSeit: Date | null }[]>`
      SELECT "totpAktivSeit" FROM "User" WHERE id = ${a.nutzer.id} FOR UPDATE`;
    if (u?.totpAktivSeit) throw new RegelFehler("Der zweite Faktor ist bereits eingerichtet.");
    const art = await pruefeFaktor(tx, a.nutzer.id, code);
    if (art !== "totp") throw new EingabeFehler({ code: MELDUNG_CODE });
    const jetzt = new Date();
    await tx.user.update({ where: { id: a.nutzer.id }, data: { totpAktivSeit: jetzt } });
    await tx.wiederherstellungsCode.deleteMany({ where: { userId: a.nutzer.id } });
    await tx.wiederherstellungsCode.createMany({
      data: codes.map((c) => ({ userId: a.nutzer.id, hash: hashWiederherstellungsCode(c) })),
    });
    if (sessionToken) {
      await tx.session.updateMany({ where: { sessionToken, userId: a.nutzer.id }, data: { zweiterFaktorBestaetigtAm: jetzt } });
    }
    await auditEintrag(tx, akteur, "zweiter-faktor-einrichten", "User", a.nutzer.id);
    return codes;
  });
}

/**
 * Versuchsgrenze je Nutzer (Paket „sicher“): gezählt wird jeder Versuch vor der Prüfung von Code bzw. Passwort;
 * danach klare Meldung mit Wartezeit (429).
 */
async function verlangeVersuch(b: Versuchsgrenze, nutzerId: string): Promise<void> {
  const r = await b.pruefe(nutzerId);
  if (r.erlaubt) return;
  const minuten = Math.max(1, Math.ceil(r.wartenSekunden / 60));
  throw new ZuVieleAnfragenFehler(r.wartenSekunden, `Zu viele Versuche. Bitte in ${minuten} ${minuten === 1 ? "Minute" : "Minuten"} erneut versuchen.`);
}

/** Schaltet den zweiten Faktor ab; verlangt einen gültigen Code (aus der App oder einen Wiederherstellungscode). */
export async function schalteTotpAb(akteur: Akteur, code: string): Promise<void> {
  const a = verlangeSitzung(akteur);
  await verlangeVersuch(zweiterFaktorGrenzen(a.nutzer.rolle).jeNutzer, a.nutzer.id);
  await db.$transaction(async (tx) => {
    const u = await tx.user.findUniqueOrThrow({ where: { id: a.nutzer.id }, select: { totpAktivSeit: true } });
    if (!u.totpAktivSeit) throw new RegelFehler("Der zweite Faktor ist nicht eingerichtet.");
    if (!(await pruefeFaktor(tx, a.nutzer.id, code))) throw new EingabeFehler({ code: MELDUNG_CODE });
    await tx.user.update({
      where: { id: a.nutzer.id },
      data: { totpAktivSeit: null, totpGeheimnisVerschluesselt: null, totpLetzterSchritt: null },
    });
    await tx.wiederherstellungsCode.deleteMany({ where: { userId: a.nutzer.id } });
    await auditEintrag(tx, akteur, "zweiter-faktor-abschalten", "User", a.nutzer.id);
  });
}

/**
 * Passwort ändern (nur Mieter-Konten): verlangt das bisherige Passwort. Alle anderen Sitzungen enden;
 * die aktuelle bleibt.
 */
export async function aenderePasswort(
  akteur: Akteur,
  eingabe: { alt: string; neu: string; wiederholung: string },
  sessionToken: string | null,
): Promise<{ beendeteSitzungen: number }> {
  const a = verlangeSitzung(akteur);
  if (a.nutzer.rolle !== "MIETER") throw new VerbotenFehler("Ein Passwort gibt es nur für Mieter-Konten.");
  await verlangeVersuch(anmeldeBegrenzung.passwortAendernJeNutzer, a.nutzer.id);
  const u = await db.user.findUniqueOrThrow({ where: { id: a.nutzer.id }, select: { email: true, passwortHash: true } });
  if (!u.passwortHash || !(await pruefePasswort(String(eingabe.alt ?? ""), u.passwortHash))) {
    throw new EingabeFehler({ alt: "Das bisherige Passwort stimmt nicht." });
  }
  const neu = String(eingabe.neu ?? "");
  const regel = pruefePasswortRegeln(neu, u.email);
  if (regel) throw new EingabeFehler({ neu: regel });
  if (neu !== String(eingabe.wiederholung ?? "")) throw new EingabeFehler({ wiederholung: "Die beiden Eingaben stimmen nicht überein." });
  const passwortHash = await hashPasswort(neu);
  return db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: a.nutzer.id }, data: { passwortHash, fehlversuche: 0, gesperrtBis: null } });
    const andere = await tx.session.deleteMany({
      where: { userId: a.nutzer.id, ...(sessionToken ? { NOT: { sessionToken } } : {}) },
    });
    await auditEintrag(tx, akteur, "passwort-aendern", "User", a.nutzer.id, { beendeteSitzungen: andere.count });
    return { beendeteSitzungen: andere.count };
  });
}
