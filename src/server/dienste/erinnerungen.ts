// Erinnerungen der eigenen Person (Paket „erinnerungen“): Liste „Was steht an“, Zähler der Glocke, gelesen,
// „Jetzt prüfen“, eigene Einstellungen. Jede Person sieht und ändert nur ihre eigenen Hinweise und Einstellungen;
// Mieter nie (verlangeLesen). Lesen ab VIEWER, auch per Key (REST/MCP-Art „erinnerungen“); alles Schreibende nur
// über die Web-Sitzung, auch für Betrachter (eigener Lesestand, keine Fachdaten).
//
// AuditLog: Einstellungen ja; Lesestand („gelesen“, „alle gelesen“) und „Jetzt prüfen“ nicht – sie ändern keine
// Fachdaten, nur den persönlichen Stand der Hinweise (Agent).

import { cache } from "react";
import { z } from "zod";
import { heute as heuteBerechnen } from "@/lib/datum";
import { ANLASS_SCHALTER, EREIGNISSE, istEreignis } from "@/lib/erinnerungen/anlaesse";
import { leseEinstellungen, VORLAUF_MAX, type ErinnerungsEinstellungen } from "@/lib/erinnerungen/einstellungen";
import { gruppeVon } from "@/lib/erinnerungen/regeln";
import { NichtGefundenFehler, VerbotenFehler } from "@/server/access/fehler";
import { verlangeLesen } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { ladeSicht } from "@/server/access/sicht";
import { auditEintrag } from "@/server/audit";
import { db } from "@/server/db";
import { gleicheAb } from "@/server/erinnerungen/abgleich";
import { beschreibe } from "@/server/erinnerungen/anzeige";
import { fuehreErinnerungslaufAus } from "@/server/erinnerungen/lauf";
import { pruefe } from "./gemeinsam";

export const MELDUNG_NUR_WEB = "Erinnerungen ändert jede Person selbst in der Web-Oberfläche.";
const UNBEKANNT = "Diesen Hinweis gibt es nicht.";

function verlangeEigeneSitzung(akteur: Akteur): void {
  verlangeLesen(akteur);
  if (akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_NUR_WEB);
}

export type ErinnerungsGruppe = "neu" | "ueberfaellig" | "woche" | "spaeter";
export const GRUPPEN: readonly ErinnerungsGruppe[] = ["neu", "ueberfaellig", "woche", "spaeter"];

export interface ErinnerungsAnzeige {
  id: string;
  anlass: string;
  gruppe: ErinnerungsGruppe;
  titel: string;
  text: string;
  ziel: string;
  /** Stichtag JJJJ-MM-TT */
  datum: string;
  gelesen: boolean;
  erzeugtAm: string;
}

/** Aktive Hinweise: nicht zurückgezogen; Ereignisse nur, solange sie ungelesen sind. */
function aktivBedingung(nutzerId: string) {
  return { nutzerId, erledigtAm: null, OR: [{ anlass: { notIn: [...EREIGNISSE] } }, { gelesenAm: null }] };
}

const AUSWAHL = { id: true, schluessel: true, anlass: true, bezugId: true, datum: true, daten: true, gelesenAm: true, erzeugtAm: true } as const;

async function anzeigen(akteur: Akteur, zeilen: { id: string; schluessel: string; anlass: string; bezugId: string | null; datum: Date; daten: unknown; gelesenAm: Date | null; erzeugtAm: Date }[]) {
  const texte = await beschreibe(akteur, zeilen);
  const heute = heuteBerechnen();
  const liste: (ErinnerungsAnzeige & { bezugId: string | null; schluessel: string })[] = [];
  for (const z of zeilen) {
    const t = texte.get(z.id);
    if (!t) continue;
    liste.push({
      id: z.id,
      schluessel: z.schluessel,
      anlass: z.anlass,
      bezugId: z.bezugId,
      gruppe: istEreignis(z.anlass) ? "neu" : gruppeVon(z.datum, heute),
      ...t,
      datum: z.datum.toISOString().slice(0, 10),
      gelesen: z.gelesenAm !== null,
      erzeugtAm: z.erzeugtAm.toISOString(),
    });
  }
  return liste.sort((a, b) => GRUPPEN.indexOf(a.gruppe) - GRUPPEN.indexOf(b.gruppe) || a.datum.localeCompare(b.datum) || a.id.localeCompare(b.id));
}

/** „Was steht an“: eigene aktive Hinweise mit Text (nur Sichtbares), geordnet nach Gruppe und Stichtag. */
export async function listeMeineErinnerungen(akteur: Akteur): Promise<ErinnerungsAnzeige[]> {
  return listeHinweiseMitBezug(akteur);
}

/** Dasselbe mit Schlüssel und Bezug (Id der Aufgabe, des Mietverhältnisses …) für die Seite „Was steht an“ (Paket „startseite“). */
export async function listeHinweiseMitBezug(akteur: Akteur): Promise<(ErinnerungsAnzeige & { bezugId: string | null; schluessel: string })[]> {
  verlangeLesen(akteur);
  const zeilen = await db.erinnerung.findMany({ where: aktivBedingung(akteur.nutzer.id), select: AUSWAHL, orderBy: [{ datum: "asc" }, { id: "asc" }] });
  return anzeigen(akteur, zeilen);
}

/** Ein eigener Hinweis (auch zurückgezogen oder gelesen); fremde und unsichtbare → 404. */
export async function holeMeineErinnerung(akteur: Akteur, id: string): Promise<ErinnerungsAnzeige & { erledigt: boolean }> {
  verlangeLesen(akteur);
  const z = await db.erinnerung.findFirst({ where: { id, nutzerId: akteur.nutzer.id }, select: { ...AUSWAHL, erledigtAm: true } });
  if (!z) throw new NichtGefundenFehler(UNBEKANNT);
  const [a] = await anzeigen(akteur, [z]);
  if (!a) throw new NichtGefundenFehler(UNBEKANNT);
  return { ...a, erledigt: z.erledigtAm !== null };
}

/** Zähler der Glocke: ungelesene aktive Hinweise. */
export async function zaehleMeineErinnerungen(akteur: Akteur): Promise<number> {
  verlangeLesen(akteur);
  return db.erinnerung.count({ where: { nutzerId: akteur.nutzer.id, erledigtAm: null, gelesenAm: null } });
}

/**
 * Markiert einen eigenen Hinweis als gelesen. Liefert die Ids, die dabei wirklich von ungelesen auf gelesen gingen
 * (leer, wenn er schon gelesen war) – für „Rückgängig machen“ (Paket „einstieg“).
 */
export async function markiereErinnerungGelesen(akteur: Akteur, id: string): Promise<string[]> {
  verlangeEigeneSitzung(akteur);
  const nutzerId = akteur.nutzer.id;
  const vorher = await db.erinnerung.findFirst({ where: { id, nutzerId }, select: { gelesenAm: true } });
  if (!vorher) throw new NichtGefundenFehler(UNBEKANNT);
  if (vorher.gelesenAm) return [];
  const { count } = await db.erinnerung.updateMany({ where: { id, nutzerId, gelesenAm: null }, data: { gelesenAm: new Date() } });
  return count > 0 ? [id] : [];
}

const RUECKGAENGIG_MAX = 1000;
const idsSchema = z.array(z.string().trim().min(1).max(64)).max(RUECKGAENGIG_MAX, "Zu viele Hinweise auf einmal.");

/**
 * „Als gelesen“ an einer Sammelzeile (Paket „feinschliff“): genau diese eigenen Hinweise. Fremde, zurückgezogene und schon gelesene Ids werden still
 * übergangen. Liefert die Ids, die dabei wirklich gelesen wurden (für „Rückgängig machen“).
 */
export async function markiereErinnerungenGelesen(akteur: Akteur, ids: unknown): Promise<string[]> {
  verlangeEigeneSitzung(akteur);
  const liste = pruefe(idsSchema, ids);
  return setzeGelesen(akteur.nutzer.id, { id: { in: liste } });
}

/** „Alle gelesen“: liefert die Ids, die dabei geändert wurden (für „Rückgängig machen“). */
export async function markiereAlleGelesen(akteur: Akteur): Promise<string[]> {
  verlangeEigeneSitzung(akteur);
  return setzeGelesen(akteur.nutzer.id, {});
}

function setzeGelesen(nutzerId: string, auswahl: { id?: { in: string[] } }): Promise<string[]> {
  return db.$transaction(async (tx) => {
    const offen = await tx.erinnerung.findMany({ where: { ...auswahl, nutzerId, erledigtAm: null, gelesenAm: null }, select: { id: true } });
    const ids = offen.map((e) => e.id);
    if (ids.length > 0) await tx.erinnerung.updateMany({ where: { id: { in: ids }, nutzerId, gelesenAm: null }, data: { gelesenAm: new Date() } });
    return ids;
  });
}

/**
 * „Rückgängig machen“ nach „Gelesen“ bzw. „Alle gelesen“ (Paket „einstieg“): setzt genau diese eigenen Hinweise wieder
 * auf ungelesen. Fremde, zurückgezogene oder inzwischen gelöschte Ids werden still übergangen. Liefert die Zahl.
 */
export async function markiereUngelesen(akteur: Akteur, ids: unknown): Promise<number> {
  verlangeEigeneSitzung(akteur);
  const liste = pruefe(idsSchema, ids);
  if (liste.length === 0) return 0;
  return (await db.erinnerung.updateMany({ where: { id: { in: liste }, nutzerId: akteur.nutzer.id, erledigtAm: null }, data: { gelesenAm: null } })).count;
}

async function eigeneEinstellungen(nutzerId: string): Promise<ErinnerungsEinstellungen> {
  const u = await db.user.findUnique({ where: { id: nutzerId }, select: { erinnerungsEinstellungen: true } });
  return leseEinstellungen(u?.erinnerungsEinstellungen);
}

/**
 * „Jetzt prüfen“: eigene Hinweise sofort abgleichen, ohne Mitteilung. Was dabei neu entsteht, gilt als zugestellt
 * (Paket „nachzug2“: die Person sieht es gerade); der Worker sendet dafür nichts nach.
 */
export async function aktualisiereMeineErinnerungen(akteur: Akteur): Promise<{ neu: number; zurueckgezogen: number }> {
  verlangeEigeneSitzung(akteur);
  const jetzt = new Date();
  return gleicheAb({ akteur, sicht: await ladeSicht(akteur), heute: heuteBerechnen(jetzt), jetzt, einstellungen: await eigeneEinstellungen(akteur.nutzer.id), lauf: {}, ohneVersand: true });
}

/**
 * Paket „nachzug“ (löst „einstieg2“ ab): Ist der Merker „Hinweise neu bestimmen“ gesetzt (neues Konto, neue oder
 * geänderte Zuordnung, `src/server/erinnerungen/vormerken.ts`), bestimmt „Was steht an“ bzw. die Glocke die Hinweise
 * der Person einmal mit dem Lauf des Workers für diese Person – ohne Mitteilung ans Gerät; was dabei entsteht, gilt als
 * zugestellt (Paket „nachzug2“), der Worker sendet dafür nichts nach – und löscht den Merker. Ohne Merker geschieht nichts (keine Abfrage, wenn der Merker aus der Sitzung
 * bekannt ist). Liefert, ob bestimmt wurde. Nur die eigene Web-Sitzung (wie „Jetzt prüfen“).
 *
 * Wer den Merker löscht, bestimmt: So rechnen Layout und Seite derselben Anfrage, zwei Tabs oder ein Doppelklick nicht
 * doppelt. Ein Merker, der nach dem Lesen neu gesetzt wurde (jüngerer Zeitpunkt), bleibt für den nächsten Aufruf
 * stehen. Scheitert der Lauf, kommt der Merker zurück. Je Anfrage einmal (`cache`: Glocke und Seite teilen das Ergebnis).
 */
async function bestimmeVorgemerkte(akteur: Akteur): Promise<boolean> {
  verlangeEigeneSitzung(akteur);
  const nutzerId = akteur.nutzer.id;
  const seit =
    akteur.nutzer.hinweiseVorgemerktAm !== undefined
      ? akteur.nutzer.hinweiseVorgemerktAm
      : ((await db.user.findUnique({ where: { id: nutzerId }, select: { hinweiseVorgemerktAm: true } }))?.hinweiseVorgemerktAm ?? null);
  if (!seit) return false;
  const { count } = await db.user.updateMany({ where: { id: nutzerId, hinweiseVorgemerktAm: { lte: seit } }, data: { hinweiseVorgemerktAm: null } });
  if (count === 0) return false;
  try {
    await fuehreErinnerungslaufAus({ nurNutzerId: nutzerId, ohneVersand: true });
  } catch (fehler) {
    await db.user.updateMany({ where: { id: nutzerId, hinweiseVorgemerktAm: null }, data: { hinweiseVorgemerktAm: seit } });
    throw fehler;
  }
  return true;
}

export const aktualisiereMeineErinnerungenVorgemerkt = cache(bestimmeVorgemerkte);

export async function holeErinnerungsEinstellungen(akteur: Akteur): Promise<ErinnerungsEinstellungen> {
  verlangeLesen(akteur);
  return eigeneEinstellungen(akteur.nutzer.id);
}

const janein = z.preprocess((w) => w === true || w === "ja" || w === "on", z.boolean());
const stunde = z.coerce.number({ error: "Bitte eine volle Stunde von 0 bis 23 angeben." }).int("Bitte eine volle Stunde von 0 bis 23 angeben.").min(0, "Bitte eine volle Stunde von 0 bis 23 angeben.").max(23, "Bitte eine volle Stunde von 0 bis 23 angeben.");
const einstellungsEingabe = z.object({
  ...Object.fromEntries(ANLASS_SCHALTER.map((a) => [a, janein])),
  vertragVorlaufTage: z.coerce
    .number({ error: `Bitte 1 bis ${VORLAUF_MAX} Tage angeben.` })
    .int(`Bitte 1 bis ${VORLAUF_MAX} Tage angeben.`)
    .min(1, `Bitte 1 bis ${VORLAUF_MAX} Tage angeben.`)
    .max(VORLAUF_MAX, `Bitte 1 bis ${VORLAUF_MAX} Tage angeben.`),
  mitteilungen: janein,
  einzelheiten: janein,
  ruheVon: stunde,
  ruheBis: stunde,
});

/** Eigene Einstellungen speichern (nur Web-Sitzung). Felder wie im Formular: Schalter „ja“/„nein“, Zahlen als Text. */
export async function speichereErinnerungsEinstellungen(akteur: Akteur, eingabe: unknown): Promise<ErinnerungsEinstellungen> {
  verlangeEigeneSitzung(akteur);
  const e = pruefe(einstellungsEingabe, eingabe) as Record<string, unknown>;
  const neu = leseEinstellungen({
    anlaesse: Object.fromEntries(ANLASS_SCHALTER.map((a) => [a, e[a]])),
    vertragVorlaufTage: e.vertragVorlaufTage,
    mitteilungen: e.mitteilungen,
    einzelheiten: e.einzelheiten,
    ruheVon: e.ruheVon,
    ruheBis: e.ruheBis,
  });
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: akteur.nutzer.id }, data: { erinnerungsEinstellungen: neu } });
    await auditEintrag(tx, akteur, "aendern", "Erinnerungseinstellungen", akteur.nutzer.id, {
      aus: ANLASS_SCHALTER.filter((a) => !neu.anlaesse[a]),
      vertragVorlaufTage: neu.vertragVorlaufTage,
      mitteilungen: neu.mitteilungen,
      einzelheiten: neu.einzelheiten,
      ruhe: `${neu.ruheVon}–${neu.ruheBis}`,
    });
  });
  return neu;
}
