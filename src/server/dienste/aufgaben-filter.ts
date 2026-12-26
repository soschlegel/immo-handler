// Filter der Aufgabenliste: Status (oder „offen“ = alles außer erledigt), Priorität, Ort, fällig/überfällig, Seite.
// Lesen aus Abfrageparametern (Seite /aufgaben, REST, MCP) und Umsetzen in eine Prisma-Bedingung. Reine Funktionen.

import type { Prisma } from "@/generated/prisma/client";
import {
  BALD_FAELLIG_TAGE,
  istAufgabenPrioritaet,
  istAufgabenStatus,
  type AufgabenPrioritaet,
  type AufgabenStatus,
} from "@/lib/aufgaben";
import { plusTage } from "@/lib/datum";
import { EingabeFehler } from "@/server/access/fehler";
import { finanzOrtFelder, leseFinanzOrt, type FinanzOrt } from "./finanz-ort";

export const FAELLIG_WERTE = ["ueberfaellig", "bald"] as const;
export type FaelligFilter = (typeof FAELLIG_WERTE)[number];

export interface AufgabenFilter {
  /** „offen“ = OFFEN, IN_ARBEIT und WARTET */
  status?: AufgabenStatus | "offen";
  prioritaet?: AufgabenPrioritaet;
  /** genau dieser Ort (bei einem Wohnobjekt nur die Aufgaben am Objekt, nicht die seiner Wohnungen) */
  ort?: FinanzOrt;
  /** nur Aufgaben zu diesem Mietverhältnis (Seite des Mietverhältnisses, Paket „mietreiter“) */
  mietverhaeltnisId?: string;
  /** „ueberfaellig“: fällig vor heute; „bald“: fällig heute bis heute + 7 Tage (beides nur nicht erledigte) */
  faellig?: FaelligFilter;
  seite?: number;
  proSeite?: number;
  /** statt `seite`: ab diesem Eintrag (REST/MCP, Paket „pflege3“) */
  offset?: number;
}

export function aufgabenBedingung(f: AufgabenFilter, heute: Date): Prisma.AufgabeWhereInput {
  const und: Prisma.AufgabeWhereInput[] = [];
  if (f.status === "offen") und.push({ status: { not: "ERLEDIGT" } });
  else if (f.status) und.push({ status: f.status });
  if (f.prioritaet) und.push({ prioritaet: f.prioritaet });
  if (f.ort) und.push(finanzOrtFelder(f.ort));
  if (f.mietverhaeltnisId) und.push({ mietverhaeltnisId: f.mietverhaeltnisId });
  if (f.faellig === "ueberfaellig") und.push({ status: { not: "ERLEDIGT" }, faelligAm: { lt: heute } });
  if (f.faellig === "bald") und.push({ status: { not: "ERLEDIGT" }, faelligAm: { gte: heute, lte: plusTage(heute, BALD_FAELLIG_TAGE) } });
  return und.length ? { AND: und } : {};
}

/**
 * Liest Filter aus Texten (`status` als Status oder „offen“, `prioritaet`, `ort` als „wohnung:id“ oder
 * `wohnobjekt`/`wohnung` als Id, `faellig`, `seite`). Leere Werte gelten als nicht gesetzt; Ungültiges → EingabeFehler.
 */
export function leseAufgabenFilter(roh: Record<string, unknown>): AufgabenFilter {
  const text = (k: string) => (typeof roh[k] === "string" ? (roh[k] as string).trim() : "");
  const fehler: Record<string, string> = {};
  const f: AufgabenFilter = {};

  const status = text("status");
  if (status) {
    if (status === "offen" || istAufgabenStatus(status)) f.status = status;
    else fehler.status = "Bitte offen, OFFEN, IN_ARBEIT, WARTET oder ERLEDIGT angeben.";
  }
  const prioritaet = text("prioritaet");
  if (prioritaet) {
    if (istAufgabenPrioritaet(prioritaet)) f.prioritaet = prioritaet;
    else fehler.prioritaet = "Bitte NIEDRIG, MITTEL, HOCH oder DRINGEND angeben.";
  }
  const ortAngaben = { ort: text("ort"), wohnobjektId: text("wohnobjekt"), wohnungId: text("wohnung") };
  if (ortAngaben.ort || ortAngaben.wohnobjektId || ortAngaben.wohnungId) {
    try {
      f.ort = leseFinanzOrt(ortAngaben);
    } catch {
      fehler.ort = "Höchstens ein Ort: wohnobjekt oder wohnung (Id).";
    }
  }
  const faellig = text("faellig");
  if (faellig) {
    if ((FAELLIG_WERTE as readonly string[]).includes(faellig)) f.faellig = faellig as FaelligFilter;
    else fehler.faellig = "Bitte ueberfaellig oder bald angeben.";
  }
  const seite = text("seite");
  if (seite && /^\d{1,6}$/.test(seite)) f.seite = Number(seite);

  if (Object.keys(fehler).length > 0) throw new EingabeFehler(fehler, Object.values(fehler)[0]);
  return f;
}
