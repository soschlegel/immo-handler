// Anrede und Name im Anschriftfeld aller Schreiben an Mieter (Paket „schreiben2“). Eine Stelle für Nebenkostenabrechnung,
// Zahlungserinnerung, Mahnung, Kautionsabrechnung und die Vorschau im Formular. Reine Funktionen.
//
// Regeln:
// 1. Ein Mieter hat die Anrede „Herr“, „Frau“, „frei“ (eigene Anredezeile) oder keine Angabe.
// 2. Eine freie Anredezeile gilt für das ganze Schreiben (bei mehreren Mietern die erste); ein Komma am Ende setzt die App.
// 3. Haben alle Mieter „Herr“ bzw. „Frau“, steht jeder in der gemeinsamen Zeile, in der Reihenfolge der Mieter:
//    „Sehr geehrte Frau Muster, sehr geehrter Herr Muster,“.
// 4. Fehlt die Angabe bei mindestens einem Mieter, heißt es für alle „Guten Tag Erika Muster und Max Muster,“.
// 5. Der Nachname für die Anrede ist die Angabe „Nachname für die Anrede“, sonst abgeleitet: „Muster, Max“ → vor dem
//    Komma; sonst das letzte Wort, mit vorangehenden kleingeschriebenen Namensteilen („Anna von der Heide“ → „von der
//    Heide“). „Dr.“ und „Prof.“ am Anfang des Namens stehen vor dem Nachnamen („Dr. Muster“).
// 6. Anschriftfeld: ein Mieter mit Anrede → Zeile „Herrn“ bzw. „Frau“ über dem Namen; mehrere mit Anrede → je eine Zeile
//    „Frau Erika Muster“, „Herrn Max Muster“; sonst wie bisher nur die Namen.

import { namenListe } from "./namen";

export const MIETER_ANREDEN = ["HERR", "FRAU", "FREI"] as const;
export type MieterAnrede = (typeof MIETER_ANREDEN)[number];

export const MIETER_ANREDE_TEXT: Record<MieterAnrede, string> = { HERR: "Herr", FRAU: "Frau", FREI: "eigene Anredezeile" };

/** Ein Mieter, wie ihn Schreiben brauchen. */
export interface BriefMieter {
  name: string;
  anrede?: MieterAnrede | null;
  /** Nachname für die Anrede (leer = abgeleitet) */
  anredeNachname?: string | null;
  /** eigene Anredezeile (nur bei „frei“) */
  anredeFrei?: string | null;
}

/** Prisma-Auswahl der Felder von `BriefMieter`. */
export const BRIEF_MIETER_AUSWAHL = { name: true, anrede: true, anredeNachname: true, anredeFrei: true } as const;

const TITEL = /^(dr|prof)\.?$/i;
const NAMENSTEIL = /^(von|vom|van|zu|zum|zur|der|den|de|del|della|di|da|dos|du|le|la|ten|ter|el|al|bin|ben)$/;
const ZUSATZ = /^(jun|jr|sen|sr)\.?$/i;

/** Nachname mit Titel aus einem Namen (Regel 5). */
export function nachnameAus(name: string): string {
  const komma = name.indexOf(",");
  if (komma > 0) return name.slice(0, komma).trim();
  const teile = name.trim().split(/\s+/).filter(Boolean);
  const titel: string[] = [];
  while (teile.length > 1 && TITEL.test(teile[0])) titel.push(teile.shift()!);
  while (teile.length > 1 && ZUSATZ.test(teile.at(-1)!)) teile.pop();
  const ab = teile.findIndex((t, i) => i > 0 && i < teile.length - 1 && NAMENSTEIL.test(t));
  return [...titel, ...(ab > 0 ? teile.slice(ab) : teile.slice(-1))].join(" ");
}

const nachname = (m: BriefMieter) => m.anredeNachname?.trim() || nachnameAus(m.name);
const freieZeile = (m: BriefMieter) => (m.anrede === "FREI" ? (m.anredeFrei ?? "").trim().replace(/[\s,]+$/, "") : "");
const mitAnrede = (mieter: readonly BriefMieter[]) => mieter.length > 0 && mieter.every((m) => (m.anrede === "HERR" || m.anrede === "FRAU") && nachname(m) !== "");

/** Fertige Anredezeile mit Komma (Regeln 2–4). */
export function anredeZeile(mieter: readonly BriefMieter[]): string {
  const frei = mieter.map(freieZeile).find(Boolean);
  if (frei) return `${frei},`;
  if (mitAnrede(mieter)) {
    const teile = mieter.map((m) => (m.anrede === "HERR" ? `sehr geehrter Herr ${nachname(m)}` : `sehr geehrte Frau ${nachname(m)}`)).join(", ");
    return `S${teile.slice(1)},`;
  }
  const namen = namenListe(mieter.map((m) => m.name));
  return namen ? `Guten Tag ${namen},` : "Guten Tag,";
}

/** Zeilen mit den Namen im Anschriftfeld (Regel 6). */
export function anschriftNamen(mieter: readonly BriefMieter[]): string[] {
  if (!mitAnrede(mieter)) return [namenListe(mieter.map((m) => m.name))];
  const wort = (m: BriefMieter) => (m.anrede === "HERR" ? "Herrn" : "Frau");
  return mieter.length === 1 ? [wort(mieter[0]), mieter[0].name.trim()] : mieter.map((m) => `${wort(m)} ${m.name.trim()}`);
}
