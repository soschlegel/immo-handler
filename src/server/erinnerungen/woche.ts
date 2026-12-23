// Wochenübersicht (Paket „erinnerungen“): montags ab 7 Uhr deutscher Zeit, einmal je Kalenderwoche und Person
// (Schlüssel `woche:<ISO-Woche>`). Inhalt nur als Zahlen: aktive Hinweise mit Stichtag bis Sonntag (überfällige
// eingeschlossen), davon Mietrückstände, und Dateien im eigenen Eingang aus den letzten sieben Tagen. Ist alles null,
// entsteht keine Übersicht. Eine ungelesene Übersicht der Vorwoche wird dabei erledigt.

import { wochenEnde, wochenuebersichtFaellig } from "@/lib/erinnerungen/regeln";
import { plusTage } from "@/lib/datum";
import type { Tx } from "@/server/db";
import type { Kontext } from "./typen";

export async function wochenuebersicht(tx: Tx, k: Kontext): Promise<number> {
  if (!k.einstellungen.anlaesse.woche) return 0;
  const woche = wochenuebersichtFaellig(k.jetzt);
  if (!woche) return 0;
  const nutzerId = k.akteur.nutzer.id;
  const schluessel = `woche:${woche}`;
  if (await tx.erinnerung.findUnique({ where: { nutzerId_schluessel: { nutzerId, schluessel } }, select: { id: true } })) return 0;
  const basis = { nutzerId, erledigtAm: null, anlass: { notIn: ["woche", "ausgeglichen"] } };
  // nacheinander: in einer Transaktion keine gleichzeitigen Abfragen
  const faellig = await tx.erinnerung.count({ where: { ...basis, datum: { lte: wochenEnde(k.heute) } } });
  const rueckstaende = await tx.erinnerung.count({ where: { ...basis, anlass: "rueckstand" } });
  const eingang = await tx.eingangsDatei.count({ where: { nutzerId, erstelltAm: { gte: plusTage(k.jetzt, -7) } } });
  if (faellig + eingang === 0) return 0;
  await tx.erinnerung.updateMany({ where: { nutzerId, anlass: "woche", erledigtAm: null }, data: { erledigtAm: k.jetzt } });
  await tx.erinnerung.create({
    data: { nutzerId, schluessel, anlass: "woche", datum: k.heute, daten: { anzahl: faellig + eingang, faellig, rueckstaende, eingang }, ...(k.ohneVersand ? { gesendetAm: k.jetzt } : {}) },
  });
  return 1;
}
