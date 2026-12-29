// Schreibt die Angaben für den Eingang der Mieter (mieter-image-angaben.ts): beim Start der App, jede Minute im Worker und gleich nach dem Ändern
// der Schalter für Mitteilungen. So stimmen sie auch, wenn eine Einstellung auf einem anderen Weg geändert wurde. Läuft auch ohne Mieter-Adresse:
// Der Eingang lässt sich dann vor der Umstellung ausprobieren.

import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { oeffentlicheAngaben } from "@/server/dienste/rechtliches";
import { mieterPushErlaubt, siegelSchluessel, vapidSchluessel } from "@/server/erinnerungen/push-stand";
import { ladeSchonfrist } from "@/server/mietkonto/laden";
import { MIETER_IMAGE_ANGABEN_ID, leseMieterImageAngaben } from "./mieter-image-angaben";

/** Gleicher Inhalt, unabhängig von der Reihenfolge der Schlüssel (jsonb ordnet sie um). */
const gleich = (a: unknown, b: unknown): boolean => {
  const ordne = (x: unknown): unknown => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([p], [q]) => (p < q ? -1 : 1)).map(([k, v]) => [k, ordne(v)])) : x);
  return JSON.stringify(ordne(a)) === JSON.stringify(ordne(b));
};

/** Bringt die Angaben auf den Stand der Einstellungen; true, wenn sich etwas geändert hat. */
export async function fuehreMieterImageAngabenNach(): Promise<boolean> {
  const mitteilungen = await mieterPushErlaubt();
  const daten = {
    rechtliches: (await oeffentlicheAngaben()) as unknown as Prisma.InputJsonValue,
    mitteilungen,
    // Schlüssel entstehen erst, wenn Mitteilungen erlaubt sind.
    vapidOeffentlich: mitteilungen ? (await vapidSchluessel()).oeffentlich : null,
    aboSchluessel: mitteilungen ? (await siegelSchluessel()).oeffentlich : null,
    schonfristTage: await ladeSchonfrist(),
  };
  const bisher = await leseMieterImageAngaben();
  if (bisher && (Object.keys(daten) as (keyof typeof daten)[]).every((k) => gleich(bisher[k], daten[k]))) return false;
  await db.mieterImageAngaben.upsert({ where: { id: MIETER_IMAGE_ANGABEN_ID }, create: { id: MIETER_IMAGE_ANGABEN_ID, ...daten }, update: daten });
  return true;
}

/** Für Start und Einstellungen: Ein Fehler hält sie nicht auf, der Worker holt es nach. */
export async function versucheMieterImageAngaben(): Promise<void> {
  try {
    await fuehreMieterImageAngabenNach();
  } catch (fehler) {
    console.error("Angaben für den Eingang der Mieter nicht nachgeführt:", fehler instanceof Error ? fehler.message : fehler);
  }
}
