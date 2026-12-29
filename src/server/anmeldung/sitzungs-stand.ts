// Stand einer Web-Sitzung aus der Datenbank: angemeldet (mit Akteur), zweiter Faktor fehlt, oder keine.
// Einzige Stelle, an der Mieter-Zugang, Sitzungsdauer der Mieter und zweiter Faktor durchgesetzt werden. Im Eingang für Mieter
// (src/lib/mieter-eingang.ts) gilt eine Sitzung der Verwaltung als keine, auch wenn jemand ihr Cookie dorthin mitbringt; umgekehrt gilt in
// der Verwaltung keine Sitzung eines Mieters, sobald die Mieter-Adresse gesetzt ist.

import { istEingangFuerMieter, mieterwegeHier } from "@/lib/mieter-eingang";
import { minimaleRolle, type Akteur } from "@/server/access/regeln";
import { db } from "@/server/db";
import { freischaltungFuer } from "./abgleich";

/** Sitzungsdauer für Mieter (Verwalter: 30 Tage über Auth.js). Gilt ab Anlage, ohne Verlängerung. */
export const MIETER_SITZUNG_MS = 7 * 24 * 60 * 60 * 1000;

export type SitzungsStand =
  | { stand: "keine" }
  | { stand: "zweiter-faktor"; userId: string }
  | { stand: "ok"; akteur: Akteur };

const KEINE: SitzungsStand = { stand: "keine" };

/** true, wenn der Nutzer mindestens einen nicht gesperrten Mieter-Zugang hat. */
export async function hatAktivenMieterZugang(userId: string): Promise<boolean> {
  return (await db.mieterZugang.count({ where: { userId, gesperrtAm: null } })) > 0;
}

export async function sitzungsStandFuerToken(
  sessionToken: string | null | undefined,
  jetzt: Date = new Date(),
): Promise<SitzungsStand> {
  if (!sessionToken) return KEINE;
  const sitzung = await db.session.findUnique({
    where: { sessionToken },
    select: {
      expires: true,
      createdAt: true,
      zweiterFaktorBestaetigtAm: true,
      user: { select: { id: true, email: true, name: true, rolle: true, totpAktivSeit: true, hinweiseVorgemerktAm: true, ansicht: true, zuschnittVorschlagen: true } },
    },
  });
  if (!sitzung || sitzung.expires.getTime() <= jetzt.getTime()) return KEINE;
  const u = sitzung.user;

  let rolle = u.rolle;
  let eingeschraenkt = false;
  if (u.rolle === "MIETER") {
    if (!mieterwegeHier()) return KEINE;
    // Mieter: 7 Tage ab Anmeldung (ohne Verlängerung) und nur mit aktivem Zugang.
    if (sitzung.createdAt.getTime() + MIETER_SITZUNG_MS <= jetzt.getTime()) return KEINE;
    if (!(await hatAktivenMieterZugang(u.id))) return KEINE;
  } else {
    if (istEingangFuerMieter()) return KEINE;
    // Verwalter: Rolle je Anfrage frisch, zusätzlich die aktuelle Freischaltung (ADMIN_EMAILS, Einladung).
    const freischaltung = await freischaltungFuer(u.email, true);
    if (!freischaltung.erlaubt) return KEINE;
    rolle = minimaleRolle(u.rolle, freischaltung.rolle);
    eingeschraenkt = freischaltung.eingeschraenkt && rolle !== "ADMIN";
  }

  if (u.totpAktivSeit && !sitzung.zweiterFaktorBestaetigtAm) return { stand: "zweiter-faktor", userId: u.id };
  return {
    stand: "ok",
    akteur: {
      art: "sitzung",
      nutzer: { id: u.id, email: u.email, name: u.name, rolle, eingeschraenkt, hinweiseVorgemerktAm: u.hinweiseVorgemerktAm, ansicht: u.ansicht, zuschnittVorschlagen: u.zuschnittVorschlagen },
    },
  };
}
