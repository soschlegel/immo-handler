// Wochenübersicht (Paket „erinnerungen“): montags ab 7 Uhr deutscher Zeit, einmal je Kalenderwoche und Person
// (Schlüssel `woche:<ISO-Woche>`). Inhalt nur als Zahlen: aktive Hinweise mit Stichtag bis Sonntag (überfällige
// eingeschlossen), davon Mietrückstände, und Dateien im eigenen Eingang aus den letzten sieben Tagen. Ist alles null,
// entsteht keine Übersicht. Eine ungelesene Übersicht der Vorwoche wird dabei erledigt.
//
// Paket „kleinkram“: Die Zahlen bleiben nicht auf dem Stand vom Montag. Jeder Abgleich führt eine noch aktive Übersicht nach und
// zieht sie zurück, wenn nichts mehr übrig ist – etwa weil der Person die Zuordnung zu einem Objekt entzogen wurde. Bis dahin zählt
// die Anzeige nur, was die Person sehen darf (`wochenZahlen` in anzeige.ts).

import { wochenEnde, wochenuebersichtFaellig } from "@/lib/erinnerungen/regeln";
import { plusTage } from "@/lib/datum";
import type { db, Tx } from "@/server/db";
import type { Kontext } from "./typen";

/** Hinweise, die in die Übersicht der Woche von `tag` zählen. */
export function wochenHinweise(nutzerId: string, tag: Date) {
  return { nutzerId, erledigtAm: null, anlass: { notIn: ["woche", "ausgeglichen"] }, OR: [{ datum: { lte: wochenEnde(tag) } }, { anlass: "rueckstand" }] };
}

/** Dateien im eigenen Eingang aus den sieben Tagen vor `bis` und danach. */
export const zaehleEingang = (client: Tx | typeof db, nutzerId: string, bis: Date) => client.eingangsDatei.count({ where: { nutzerId, erstelltAm: { gte: plusTage(bis, -7) } } });

export function wochenZahlen(hinweise: readonly { anlass: string; datum: Date }[], tag: Date, eingang: number) {
  const faellig = hinweise.filter((h) => h.datum.getTime() <= wochenEnde(tag).getTime()).length;
  return { anzahl: faellig + eingang, faellig, rueckstaende: hinweise.filter((h) => h.anlass === "rueckstand").length, eingang };
}

async function zaehle(tx: Tx, nutzerId: string, tag: Date, bis: Date) {
  // nacheinander: in einer Transaktion keine gleichzeitigen Abfragen
  const hinweise = await tx.erinnerung.findMany({ where: wochenHinweise(nutzerId, tag), select: { anlass: true, datum: true } });
  return wochenZahlen(hinweise, tag, await zaehleEingang(tx, nutzerId, bis));
}

/** Führt die Zahlen einer aktiven Übersicht nach; ohne Inhalt wird sie zurückgezogen. */
async function fuehreNach(tx: Tx, k: Kontext): Promise<void> {
  const nutzerId = k.akteur.nutzer.id;
  for (const e of await tx.erinnerung.findMany({ where: { nutzerId, anlass: "woche", erledigtAm: null, gelesenAm: null }, select: { id: true, datum: true, erzeugtAm: true, daten: true } })) {
    const daten = await zaehle(tx, nutzerId, e.datum, e.erzeugtAm);
    const alt = e.daten as Partial<typeof daten> | null;
    if (daten.anzahl === 0) await tx.erinnerung.update({ where: { id: e.id }, data: { erledigtAm: k.jetzt } });
    else if ((Object.keys(daten) as (keyof typeof daten)[]).some((f) => alt?.[f] !== daten[f])) await tx.erinnerung.update({ where: { id: e.id }, data: { daten } });
  }
}

export async function wochenuebersicht(tx: Tx, k: Kontext): Promise<number> {
  await fuehreNach(tx, k);
  if (!k.einstellungen.anlaesse.woche) return 0;
  const woche = wochenuebersichtFaellig(k.jetzt);
  if (!woche) return 0;
  const nutzerId = k.akteur.nutzer.id;
  const schluessel = `woche:${woche}`;
  if (await tx.erinnerung.findUnique({ where: { nutzerId_schluessel: { nutzerId, schluessel } }, select: { id: true } })) return 0;
  const daten = await zaehle(tx, nutzerId, k.heute, k.jetzt);
  if (daten.anzahl === 0) return 0;
  await tx.erinnerung.updateMany({ where: { nutzerId, anlass: "woche", erledigtAm: null }, data: { erledigtAm: k.jetzt } });
  await tx.erinnerung.create({ data: { nutzerId, schluessel, anlass: "woche", datum: k.heute, daten, ...(k.ohneVersand ? { gesendetAm: k.jetzt } : {}) } });
  return 1;
}
