// Aufgabe „Wohnungsgeberbestätigung ausstellen“ zum Einzug (Paket „interessenten“), in der Transaktion des Aufrufers (Anlegen eines
// Mietverhältnisses, „Als Mieter übernehmen“). Fällig zwei Wochen nach dem Mietbeginn; je Mietverhältnis entsteht höchstens eine.

import { datumZuEingabe } from "@/lib/datum";
import { WGB_AUFGABE, WGB_SCHRITT, wgbFrist } from "@/lib/wohnungsgeber/regeln";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import type { Tx } from "@/server/db";
import { legeAufgabeAnInTx } from "./aufgaben";
import { aufgabeSchema } from "./aufgaben-schemata";
import { pruefe } from "./gemeinsam";

/** false, wenn es sie schon gibt oder die Einheit ein Stellplatz ist. */
export async function legeWgbAufgabeAnInTx(tx: Tx, akteur: Akteur, mv: { id: string; wohnungId: string; beginn: Date }): Promise<boolean> {
  verlangeSchreiben(akteur);
  if ((await tx.aufgabe.count({ where: { mietverhaeltnisId: mv.id, einzugSchritt: WGB_SCHRITT } })) > 0) return false;
  if ((await tx.wohnung.findUniqueOrThrow({ where: { id: mv.wohnungId }, select: { art: true } })).art === "STELLPLATZ") return false;
  const daten = pruefe(aufgabeSchema, { ...WGB_AUFGABE, kategorie: "Einzug", faelligAm: datumZuEingabe(wgbFrist(mv.beginn)), mietverhaeltnisId: mv.id });
  await legeAufgabeAnInTx(tx, akteur, { art: "wohnung", id: mv.wohnungId }, daten, { einzugSchritt: WGB_SCHRITT });
  return true;
}
