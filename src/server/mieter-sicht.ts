// Was Mieter sehen dürfen, als Bedingungen für die Datenbank – die eine Quelle für die Dienste des Mieterbereichs (dienste/mieterportal*.ts)
// und für den Freigabe-Ordner des Mieter-Images (mieter-ablage/freigabe.ts, Paket „ablage“). Eine neue Art von Datei für Mieter bekommt hier
// ihre Bedingung und dort eine Zeile; sonst findet das Mieter-Image sie nicht.

import type { Prisma } from "@/generated/prisma/client";
import { heute } from "@/lib/datum";

/** Abrechnungen, die Mieter sehen: an sie versendet oder erledigt. */
const SICHTBARE_STATUS = ["VERSENDET", "ERLEDIGT"] as ("VERSENDET" | "ERLEDIGT")[];

/** Bedingung „Abrechnung für diesen Mieter sichtbar“. */
export function sichtbareAbrechnung(mvIds: string[]): Prisma.AbrechnungWhereInput {
  return { art: "NEBENKOSTEN", mietverhaeltnisId: { in: mvIds }, status: { in: SICHTBARE_STATUS } };
}

/** Wohnobjekte, in denen eines der Mietverhältnisse am Tag `stichtag` läuft (für Freigaben am Objekt). */
export function objektMitLaufendem(mvIds: string[], stichtag: Date): Prisma.WohnobjektWhereInput {
  return { wohnungen: { some: { mietverhaeltnisse: { some: { id: { in: mvIds }, OR: [{ ende: null }, { ende: { gte: stichtag } }] } } } } };
}

/**
 * Bedingung „Dokument für diesen Mieter sichtbar“ (über alle oder ein erlaubtes Mietverhältnis); Dokumente am
 * Wohnobjekt nur mit laufendem Mietverhältnis dort.
 */
export function sichtbaresDokument(mvIds: string[], stichtag: Date = heute()): Prisma.DokumentWhereInput {
  return {
    fuerMieter: true,
    OR: [{ mietverhaeltnisId: { in: mvIds } }, { abrechnung: sichtbareAbrechnung(mvIds) }, { wohnobjekt: objektMitLaufendem(mvIds, stichtag) }],
  };
}

/** Übergabeprotokolle: nur abgeschlossene der eigenen Mietverhältnisse. */
export function sichtbaresProtokoll(mvIds: string[]): Prisma.UebergabeprotokollWhereInput {
  return { status: "ABGESCHLOSSEN", mietverhaeltnisId: { in: mvIds } };
}

/** Schäden: nur Meldungen aus dem Mieterbereich an den erlaubten Mietverhältnissen. */
export const sichtbarerSchaden = (mvIds: string[]) => ({ gemeldetVon: "MIETERBEREICH", mietverhaeltnisId: { in: mvIds } }) satisfies Prisma.SchadenWhereInput;

/** Fotos dieser Meldungen: nur selbst hochgeladene, nie die der Verwaltung. */
export const sichtbaresSchadenFoto = (mvIds: string[]) => ({ vomMieter: true, schaden: sichtbarerSchaden(mvIds) }) satisfies Prisma.SchadenFotoWhereInput;
