// Einladungslink einlösen (öffentlich, ohne Anmeldung). Ungültige, abgelaufene, benutzte und nicht mehr
// passende Links ergeben immer dieselbe neutrale Antwort (null bzw. „ungueltig“).

import { normalisiereEmail } from "@/server/anmeldung/freischaltung";
import { auditEintrag } from "@/server/audit";
import { db, type Tx } from "@/server/db";
import { loescheMieterAbosInTx } from "@/server/erinnerungen/abos";
import { adresseFuerMieterGesperrt, einladungTrifftFremdes } from "@/server/dienste/mieter-zugang";
import { hashToken, siehtAusWieToken } from "./einladungs-token";
import { hashPasswort, pruefePasswortRegeln } from "./passwort";

export const MELDUNG_LINK_UNGUELTIG =
  "Dieser Link ist ungültig oder abgelaufen. Bitte wenden Sie sich an Ihre Vermieterin oder Ihren Vermieter.";

interface GueltigeEinladung {
  id: string;
  mieterId: string;
  email: string;
  name: string;
  zuruecksetzen: boolean;
}

async function ladeGueltige(tx: Tx | typeof db, token: string, jetzt: Date): Promise<GueltigeEinladung | null> {
  if (!siehtAusWieToken(token)) return null;
  const e = await tx.mieterEinladung.findUnique({
    where: { tokenHash: hashToken(token) },
    select: {
      id: true,
      laeuftAbAm: true,
      eingeloestAm: true,
      erstelltVonId: true,
      mieter: {
        select: { id: true, name: true, email: true, zugang: { select: { gesperrtAm: true, user: { select: { email: true } } } } },
      },
    },
  });
  if (!e || e.eingeloestAm || e.laeuftAbAm.getTime() <= jetzt.getTime() || !e.mieter.email) return null;
  const email = normalisiereEmail(e.mieter.email);
  if (e.mieter.zugang?.gesperrtAm) return null;
  if (e.mieter.zugang && normalisiereEmail(e.mieter.zugang.user.email) !== email) return null;
  if (await adresseFuerMieterGesperrt(tx, email)) return null;
  // Paket „sicher“: Links eingeschränkter Personen nur, wenn das Konto weiter keine fremden Zugänge hat.
  if (await einladungTrifftFremdes(tx, e.erstelltVonId, e.mieter.id, email)) return null;
  return { id: e.id, mieterId: e.mieter.id, email, name: e.mieter.name, zuruecksetzen: Boolean(e.mieter.zugang) };
}

/** Für die Einladungsseite: Adresse und Art des Links, oder null (neutral). */
export async function pruefeMieterEinladung(
  token: string,
  jetzt: Date = new Date(),
): Promise<{ email: string; zuruecksetzen: boolean } | null> {
  const e = await ladeGueltige(db, token, jetzt);
  return e ? { email: e.email, zuruecksetzen: e.zuruecksetzen } : null;
}

export type EinloesenErgebnis =
  | { status: "ok" }
  | { status: "ungueltig" }
  | { status: "passwort"; feldFehler: Record<string, string> };

/**
 * Löst einen Link ein: legt den Nutzer (Rolle MIETER) und den Zugang an bzw. setzt nur das Passwort neu.
 * Danach sind alle Sitzungen des Nutzers beendet, Mitteilungen auf seinen Geräten aus und die Fehlversuche zurückgesetzt. Ein Link wirkt genau einmal.
 */
export async function loeseMieterEinladungEin(
  token: string,
  passwort: string,
  wiederholung: string,
  jetzt: Date = new Date(),
): Promise<EinloesenErgebnis> {
  const vorab = await ladeGueltige(db, token, jetzt);
  if (!vorab) return { status: "ungueltig" };
  const regel = pruefePasswortRegeln(passwort, vorab.email);
  if (regel) return { status: "passwort", feldFehler: { passwort: regel } };
  if (passwort !== wiederholung) return { status: "passwort", feldFehler: { wiederholung: "Die beiden Eingaben stimmen nicht überein." } };
  const passwortHash = await hashPasswort(passwort);

  return db.$transaction(async (tx): Promise<EinloesenErgebnis> => {
    // Erneut prüfen (in der Transaktion) und den Link atomar als eingelöst markieren.
    const e = await ladeGueltige(tx, token, jetzt);
    if (!e) return { status: "ungueltig" };
    const { count } = await tx.mieterEinladung.updateMany({ where: { id: e.id, eingeloestAm: null }, data: { eingeloestAm: jetzt } });
    if (count !== 1) return { status: "ungueltig" };

    const vorhanden = await tx.user.findFirst({
      where: { email: { equals: e.email, mode: "insensitive" } },
      select: { id: true, rolle: true },
    });
    if (vorhanden && vorhanden.rolle !== "MIETER") return { status: "ungueltig" };
    const zugang = await tx.mieterZugang.findUnique({ where: { mieterId: e.mieterId }, select: { userId: true } });
    if (zugang && zugang.userId !== vorhanden?.id) return { status: "ungueltig" };
    const nutzer = vorhanden
      ? await tx.user.update({
          where: { id: vorhanden.id },
          data: { passwortHash, fehlversuche: 0, gesperrtBis: null },
          select: { id: true, email: true, name: true },
        })
      : await tx.user.create({
          data: { email: e.email, name: e.name, rolle: "MIETER", passwortHash },
          select: { id: true, email: true, name: true },
        });
    if (!zugang) await tx.mieterZugang.create({ data: { userId: nutzer.id, mieterId: e.mieterId } });
    const sitzungen = await tx.session.deleteMany({ where: { userId: nutzer.id } });
    // Wie die Sitzungen: Mitteilungen auf früher genutzten Geräten enden, wenn das Passwort neu gesetzt wird.
    await loescheMieterAbosInTx(tx, nutzer.id);

    await auditEintrag(
      tx,
      { art: "sitzung", nutzer: { ...nutzer, rolle: "MIETER", eingeschraenkt: false } },
      e.zuruecksetzen ? "passwort-neu-gesetzt" : "zugang-eingeloest",
      "Mieter",
      e.mieterId,
      { einladungId: e.id, beendeteSitzungen: sitzungen.count },
    );
    return { status: "ok" };
  });
}
