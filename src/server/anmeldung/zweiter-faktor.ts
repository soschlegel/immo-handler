// Zweiter Faktor prüfen (TOTP oder Wiederherstellungscode) und eine Sitzung als bestätigt markieren.
// Gilt für Passwort- und OAuth-Anmeldungen gleich; API-Keys sind nicht betroffen.

import { istEingangFuerMieter } from "@/lib/mieter-eingang";
import { db, type Tx } from "@/server/db";
import { entschluesseln } from "@/server/secret-box";
import { anmeldeBegrenzung } from "./begrenzung";
import { sitzungsSchluessel } from "./sitzung";
import { hashWiederherstellungsCode, pruefeTotp, siehtAusWieWiederherstellungsCode } from "./totp";

/** Zweck für secret-box: Schlüssel nur für TOTP-Geheimnisse. */
export const TOTP_ZWECK = "totp-geheimnis";

export type FaktorArt = "totp" | "wiederherstellung";

/**
 * Prüft einen Code für einen Nutzer mit aktivem oder gerade einzurichtendem TOTP. Ein TOTP-Code gilt nur, wenn sein
 * Zeitschritt neuer ist als der zuletzt verwendete; ein Wiederherstellungscode nur einmal (nur bei aktivem TOTP).
 */
export async function pruefeFaktor(
  tx: Tx | typeof db,
  userId: string,
  eingabe: string,
  jetzt: Date = new Date(),
): Promise<FaktorArt | null> {
  const u = await tx.user.findUnique({
    where: { id: userId },
    select: { totpGeheimnisVerschluesselt: true, totpAktivSeit: true, totpLetzterSchritt: true },
  });
  if (!u?.totpGeheimnisVerschluesselt) return null;
  const text = String(eingabe ?? "").trim().slice(0, 64);

  if (u.totpAktivSeit && siehtAusWieWiederherstellungsCode(text)) {
    const { count } = await tx.wiederherstellungsCode.updateMany({
      where: { userId, hash: hashWiederherstellungsCode(text), benutztAm: null },
      data: { benutztAm: jetzt },
    });
    return count === 1 ? "wiederherstellung" : null;
  }

  let geheimnis: string;
  try {
    geheimnis = entschluesseln(u.totpGeheimnisVerschluesselt, TOTP_ZWECK);
  } catch {
    return null;
  }
  const schritt = pruefeTotp(geheimnis, text, jetzt.getTime(), u.totpLetzterSchritt);
  if (schritt === null) return null;
  // Atomar: derselbe Code (Zeitschritt) zählt auch bei gleichzeitigen Anfragen nur einmal.
  const { count } = await tx.user.updateMany({
    where: { id: userId, OR: [{ totpLetzterSchritt: null }, { totpLetzterSchritt: { lt: schritt } }] },
    data: { totpLetzterSchritt: schritt },
  });
  return count === 1 ? "totp" : null;
}

/**
 * Ist der gespeicherte zweite Faktor mit dem Schlüssel dieses Eingangs lesbar? Nach dem Umzug auf die Mieter-Adresse (eigenes Geheimnis) sind es
 * die früher eingerichteten nicht. Er bleibt trotzdem verlangt: Codes der App scheitern, Wiederherstellungscodes (nur ein Hash, ohne Schlüssel)
 * gelten weiter; sonst setzt die Verwaltung ihn am Mieter zurück. Nie wird ohne zweiten Faktor angemeldet.
 */
export function faktorLesbar(geheimnisVerschluesselt: string | null): boolean {
  if (!geheimnisVerschluesselt) return true;
  try {
    entschluesseln(geheimnisVerschluesselt, TOTP_ZWECK);
    return true;
  } catch {
    return false;
  }
}

/** Für die Seite „Zweiter Faktor“ (nach richtigem Passwort): stammt er von einem anderen Eingang? */
export async function faktorFremd(userId: string): Promise<boolean> {
  const u = await db.user.findUnique({ where: { id: userId }, select: { totpGeheimnisVerschluesselt: true } });
  return !faktorLesbar(u?.totpGeheimnisVerschluesselt ?? null);
}

export type BestaetigungsErgebnis =
  | { status: "ok" }
  | { status: "falsch" }
  | { status: "verworfen" }
  | { status: "keine" };

/**
 * Bestätigt den zweiten Faktor für eine Sitzung. Nach zu vielen Versuchen wird die Sitzung gelöscht
 * („verworfen“); dann ist eine neue Anmeldung nötig.
 */
export async function bestaetigeSitzung(
  sessionToken: string | null,
  eingabe: string,
  jetzt: Date = new Date(),
): Promise<BestaetigungsErgebnis> {
  if (!sessionToken) return { status: "keine" };
  const sitzung = await db.session.findUnique({
    where: { sessionToken },
    select: { userId: true, expires: true, zweiterFaktorBestaetigtAm: true, user: { select: { totpAktivSeit: true, rolle: true } } },
  });
  if (!sitzung || sitzung.expires.getTime() <= jetzt.getTime()) return { status: "keine" };
  // Im Eingang für Mieter keine Codes für Sitzungen der Verwaltung prüfen (sonst ließe sich dort weiterraten).
  if (istEingangFuerMieter() && sitzung.user.rolle !== "MIETER") return { status: "keine" };
  if (sitzung.zweiterFaktorBestaetigtAm || !sitzung.user.totpAktivSeit) return { status: "ok" };

  const jeSitzung = anmeldeBegrenzung.zweiterFaktorJeSitzung.pruefe(sitzungsSchluessel(sessionToken), jetzt.getTime());
  const jeNutzer = anmeldeBegrenzung.zweiterFaktorJeNutzer.pruefe(sitzung.userId, jetzt.getTime());
  if (!jeSitzung.erlaubt || !jeNutzer.erlaubt) {
    await db.$transaction(async (tx) => {
      await tx.session.deleteMany({ where: { sessionToken } });
      await tx.auditLog.create({
        data: { nutzerId: sitzung.userId, kanal: "WEB", aktion: "zweiter-faktor-verworfen", objektArt: "User", objektId: sitzung.userId },
        select: { id: true },
      });
    });
    return { status: "verworfen" };
  }

  return db.$transaction(async (tx): Promise<BestaetigungsErgebnis> => {
    const art = await pruefeFaktor(tx, sitzung.userId, eingabe, jetzt);
    const protokoll = { nutzerId: sitzung.userId, kanal: "WEB" as const, objektArt: "User", objektId: sitzung.userId };
    if (!art) {
      await tx.auditLog.create({ data: { ...protokoll, aktion: "zweiter-faktor-fehlgeschlagen" }, select: { id: true } });
      return { status: "falsch" };
    }
    await tx.session.update({ where: { sessionToken }, data: { zweiterFaktorBestaetigtAm: jetzt } });
    await tx.auditLog.create({ data: { ...protokoll, aktion: "zweiter-faktor-bestaetigt", details: { art } }, select: { id: true } });
    return { status: "ok" };
  });
}
