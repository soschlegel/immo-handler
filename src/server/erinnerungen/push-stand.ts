// Mitteilungen am Gerät ohne Versand: Schalter, VAPID-Schlüssel der Installation und Verschlüsselung der Abonnements (Regeln im Kopf
// von push.ts). Getrennt, damit der Eingang der Mieter Geräte anmelden kann, ohne den Versand zu laden.
//
// Abonnements aus dem Eingang der Mieter sind versiegelt (Paket „mieteradresse“, src/server/push/versiegelung.ts): Er kennt nur den
// öffentlichen Schlüssel aus `MieterImageAngaben`. Das Schlüsselpaar entsteht hier beim ersten Bedarf (Systemzustand „push-siegel“, privater Teil
// verschlüsselt). Alle anderen liegen wie bisher in secret-box.

import { createHash } from "node:crypto";
import { db, type Tx } from "@/server/db";
import { entschluesseln, verschluesseln } from "@/server/secret-box";
import { erzeugeSiegelSchluessel, istVersiegelt, oeffneSiegel, versiegle, type SiegelSchluessel } from "@/server/push/versiegelung";
import { erzeugeVapidSchluessel, type VapidSchluessel } from "@/server/push/verschluesselung";

const VAPID = "push-vapid";
const SIEGEL = "push-siegel";
const EINSTELLUNG = "erinnerungen";
const ZWECK_VAPID = "push-vapid";
const ZWECK_ABO = "push-abo";
const ZWECK_SIEGEL = "push-siegel";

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

/** Schlüsselpaar, mit dem der Eingang der Mieter Abonnements versiegelt; beim ersten Aufruf erzeugt. Nur Verwaltung und Worker. */
export async function siegelSchluessel(): Promise<SiegelSchluessel> {
  const lies = async (tx: Pick<typeof db, "systemzustand"> = db): Promise<SiegelSchluessel | null> => {
    const z = await tx.systemzustand.findUnique({ where: { schluessel: SIEGEL }, select: { daten: true } });
    const d = z?.daten as { oeffentlich?: string; privat?: string } | undefined;
    return d?.oeffentlich && d.privat ? { oeffentlich: d.oeffentlich, privat: entschluesseln(d.privat, ZWECK_SIEGEL) } : null;
  };
  const vorhanden = await lies();
  if (vorhanden) return vorhanden;
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('push-siegel'))`;
    const inzwischen = await lies(tx);
    if (inzwischen) return inzwischen;
    const neu = erzeugeSiegelSchluessel();
    await tx.systemzustand.create({ data: { schluessel: SIEGEL, daten: { oeffentlich: neu.oeffentlich, privat: verschluesseln(neu.privat, ZWECK_SIEGEL) } } });
    return neu;
  });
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

/** Wie `verschluesseleAbo`, aber nur mit `siegelSchluessel` wieder lesbar. */
export function versiegeleAbo(a: AboDaten, oeffentlich: string): string {
  return versiegle(JSON.stringify(a), oeffentlich, ZWECK_ABO);
}

/** null, wenn es sich nicht öffnen lässt. */
export async function leseAbo(box: string): Promise<AboDaten | null> {
  try {
    return JSON.parse(istVersiegelt(box) ? oeffneSiegel(box, await siegelSchluessel(), ZWECK_ABO) : entschluesseln(box, ZWECK_ABO)) as AboDaten;
  } catch {
    return null;
  }
}
