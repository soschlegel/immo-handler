// Mitteilungen am Gerät (Paket „erinnerungen“): VAPID-Schlüssel der Installation, Schalter für die ganze
// Installation, Abonnements und Versand. Netz nur über den gesicherten Abruf-Weg (`src/server/abruf/push.ts`).
//
// - VAPID: ein Schlüsselpaar je Installation, beim ersten Bedarf erzeugt (Sperre über Advisory-Lock), im
//   Systemzustand „push-vapid“; der private Schlüssel nur verschlüsselt (secret-box, Zweck „push-vapid“).
// - Schalter „Mitteilungen am Gerät“ für die ganze Installation (Systemzustand „erinnerungen“, nur ADMIN): aus = kein
//   Versand, kein Anmelden neuer Geräte; Hinweise in der App bleiben. Daneben der Schalter für Mieter (Paket „nacharbeit7“): aus =
//   nur die Mieter bekommen nichts; er wirkt nur, wenn Mitteilungen überhaupt erlaubt sind.
// - Bereiche: Ein Abonnement gehört der Verwaltung oder dem Mieterbereich (`PushAbo.fuerMieter`); `sendeAnGeraete` sendet nur an die
//   Geräte des genannten Bereichs (Vorgabe Verwaltung).
// - Abonnements: Endpunkt und Schlüssel verschlüsselt (Zweck „push-abo“), eindeutig über SHA-256 des Endpunkts.
// - An den Push-Dienst geht nur: der verschlüsselte Rumpf (Titel, Text, Ziel-Pfad in der App – neutral, außer die
//   Person schaltet „mit Einzelheiten“ ein), die VAPID-Anmeldung (Ursprung des Dienstes, Ablaufzeit, Kontakt =
//   Adresse der Installation) und die Kopfzeilen TTL und Urgency.

import { createHash } from "node:crypto";
import type { Mitteilung } from "@/lib/erinnerungen/anlaesse";
import { dnsAufloeser, type Aufloeser } from "@/server/abruf/abrufer";
import { pushHost, sendeAnPushDienst, type PushErgebnis } from "@/server/abruf/push";
import { erzeugeTransport, type Transport } from "@/server/abruf/transport";
import { db, type Tx } from "@/server/db";
import { entschluesseln, verschluesseln } from "@/server/secret-box";
import { erzeugeVapidSchluessel, pushAnfrage, type VapidSchluessel } from "@/server/push/verschluesselung";

const VAPID = "push-vapid";
const EINSTELLUNG = "erinnerungen";
const ZWECK_VAPID = "push-vapid";
const ZWECK_ABO = "push-abo";

export interface PushVersand {
  transport: Transport;
  aufloeser: Aufloeser;
}

let versand: PushVersand | null = null;

/** Netzweg des Versands; Tests setzen einen nachgestellten Dienst (`setzePushVersand`). */
export function pushVersand(): PushVersand {
  versand ??= { transport: erzeugeTransport(), aufloeser: dnsAufloeser };
  return versand;
}

/** Nur für Tests: nachgestellter Push-Dienst (null = wieder echt). */
export function setzePushVersand(neu: PushVersand | null): void {
  versand = neu;
}

async function leseSchalter(tx: Pick<Tx, "systemzustand">): Promise<{ pushAus: boolean; mieterPushAus: boolean }> {
  const z = await tx.systemzustand.findUnique({ where: { schluessel: EINSTELLUNG }, select: { daten: true } });
  const d = z?.daten as { pushAus?: unknown; mieterPushAus?: unknown } | undefined;
  return { pushAus: d?.pushAus === true, mieterPushAus: d?.mieterPushAus === true };
}

export async function pushErlaubt(): Promise<boolean> {
  return !(await leseSchalter(db)).pushAus;
}

/** Dürfen Mitteilungen an Mieter hinaus? Beide Schalter müssen an sein. */
export async function mieterPushErlaubt(): Promise<boolean> {
  const s = await leseSchalter(db);
  return !s.pushAus && !s.mieterPushAus;
}

/** Stellung des Schalters für Mieter, unabhängig vom Schalter der Installation (Anzeige in den Einstellungen). */
export async function mieterSchalterAn(): Promise<boolean> {
  return !(await leseSchalter(db)).mieterPushAus;
}

/** Ändert einen der beiden Schalter, der andere bleibt. */
export async function speicherePushSchalter(tx: Tx, aenderung: { pushAus: boolean } | { mieterPushAus: boolean }): Promise<void> {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('push-schalter'))`;
  const daten = { ...(await leseSchalter(tx)), ...aenderung };
  await tx.systemzustand.upsert({ where: { schluessel: EINSTELLUNG }, create: { schluessel: EINSTELLUNG, daten }, update: { daten } });
}

/** VAPID-Schlüssel der Installation; beim ersten Aufruf erzeugt. */
export async function vapidSchluessel(): Promise<VapidSchluessel> {
  const lies = async (tx: Pick<typeof db, "systemzustand"> = db) => {
    const z = await tx.systemzustand.findUnique({ where: { schluessel: VAPID }, select: { daten: true } });
    const d = z?.daten as { oeffentlich?: string; privat?: string } | undefined;
    if (!d?.oeffentlich || !d.privat) return null;
    return { oeffentlich: d.oeffentlich, privatJwk: JSON.parse(entschluesseln(d.privat, ZWECK_VAPID)) } as VapidSchluessel;
  };
  const vorhanden = await lies();
  if (vorhanden) return vorhanden;
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('push-vapid'))`;
    const inzwischen = await lies(tx);
    if (inzwischen) return inzwischen;
    const neu = erzeugeVapidSchluessel();
    const daten = { oeffentlich: neu.oeffentlich, privat: verschluesseln(JSON.stringify(neu.privatJwk), ZWECK_VAPID) };
    await tx.systemzustand.create({ data: { schluessel: VAPID, daten } });
    return neu;
  });
}

/** Kontakt in der VAPID-Anmeldung: die Adresse der Installation (https), sonst ein neutraler Platzhalter. */
export function vapidSubjekt(): string {
  const url = process.env.AUTH_URL;
  try {
    if (url && new URL(url).protocol === "https:") return new URL(url).origin;
  } catch {
    // ungültig: Platzhalter
  }
  return "mailto:push@immobilienverwaltung.invalid";
}

export function endpunktHash(endpunkt: string): string {
  return createHash("sha256").update(endpunkt).digest("hex");
}

export interface AboDaten {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export function verschluesseleAbo(a: AboDaten): string {
  return verschluesseln(JSON.stringify(a), ZWECK_ABO);
}

function leseAbo(box: string): AboDaten | null {
  try {
    return JSON.parse(entschluesseln(box, ZWECK_ABO)) as AboDaten;
  } catch {
    return null;
  }
}

export interface VersandErgebnis {
  ok: number;
  spaeter: number;
  fehler: number;
  entfernt: number;
}

/**
 * Sendet eine Mitteilung an alle Geräte einer Person in einem Bereich (Vorgabe Verwaltung, sonst `fuerMieter`); abgelaufene
 * Abonnements (404/410) werden entfernt. `dringend`: Urgency „high“ (auch im Stromsparen). `angemeldetVor`: nur Geräte, die schon
 * vorher angemeldet waren.
 */
export async function sendeAnGeraete(nutzerId: string, m: Mitteilung, o: { fuerMieter?: boolean; angemeldetVor?: Date; dringend?: boolean } = {}): Promise<VersandErgebnis> {
  const abos = await db.pushAbo.findMany({ where: { nutzerId, fuerMieter: o.fuerMieter ?? false, ...(o.angemeldetVor ? { erstelltAm: { lt: o.angemeldetVor } } : {}) }, select: { id: true, abo: true } });
  const e: VersandErgebnis = { ok: 0, spaeter: 0, fehler: 0, entfernt: 0 };
  if (abos.length === 0) return e;
  const v = await vapidSchluessel();
  const subjekt = vapidSubjekt();
  const wege = pushVersand();
  for (const zeile of abos) {
    const a = leseAbo(zeile.abo);
    let ergebnis: PushErgebnis = "fehler";
    if (a && pushHost(a.endpoint)) {
      try {
        const anfrage = pushAnfrage(a.endpoint, { p256dh: a.p256dh, auth: a.auth }, m, v, subjekt, { dringend: o.dringend });
        ergebnis = (await sendeAnPushDienst(a.endpoint, anfrage, wege)).ergebnis;
      } catch {
        ergebnis = "fehler";
      }
    }
    if (ergebnis === "ok") {
      e.ok++;
      await db.pushAbo.update({ where: { id: zeile.id }, data: { zuletztAm: new Date() } });
    } else if (ergebnis === "weg" || !a) {
      e.entfernt++;
      await db.pushAbo.deleteMany({ where: { id: zeile.id } });
    } else if (ergebnis === "spaeter") e.spaeter++;
    else e.fehler++;
  }
  return e;
}
