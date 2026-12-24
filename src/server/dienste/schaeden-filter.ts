// Filter der Schäden (Seite /schaeden, REST, MCP): Status (oder „offen“/„abgeschlossen“), Dringlichkeit, Ort, Mietverhältnis.
// Lesen aus Abfrageparametern und Umsetzen in eine Prisma-Bedingung. Reine Funktionen.
// Ein Wohnobjekt als Ort zeigt auch die Schäden an seinen Einheiten: Ein Schaden im Haus soll dort nicht fehlen.

import type { Prisma } from "@/generated/prisma/client";
import { ABGESCHLOSSEN, DRINGLICHKEITEN, SCHADEN_STATUS, type Dringlichkeit, type SchadenStatus } from "@/lib/schaeden/arten";
import { EingabeFehler } from "@/server/access/fehler";
import { leseFinanzOrt, type FinanzOrt } from "./finanz-ort";

export interface SchadenFilter {
  status?: SchadenStatus | "offen" | "abgeschlossen";
  dringlichkeit?: Dringlichkeit;
  ort?: FinanzOrt;
  mietverhaeltnisId?: string;
  seite?: number;
  proSeite?: number;
  offset?: number;
}

export const OFFENER_SCHADEN = { status: { notIn: [...ABGESCHLOSSEN] } } satisfies Prisma.SchadenWhereInput;

export function schadenBedingung(f: SchadenFilter): Prisma.SchadenWhereInput {
  const und: Prisma.SchadenWhereInput[] = [];
  if (f.status === "offen") und.push(OFFENER_SCHADEN);
  else if (f.status === "abgeschlossen") und.push({ status: { in: [...ABGESCHLOSSEN] } });
  else if (f.status) und.push({ status: f.status });
  if (f.dringlichkeit) und.push({ dringlichkeit: f.dringlichkeit });
  if (f.ort) und.push(f.ort.art === "wohnung" ? { wohnungId: f.ort.id } : { OR: [{ wohnobjektId: f.ort.id }, { wohnung: { wohnobjektId: f.ort.id } }] });
  if (f.mietverhaeltnisId) und.push({ mietverhaeltnisId: f.mietverhaeltnisId });
  return und.length ? { AND: und } : {};
}

/** Leere Werte gelten als nicht gesetzt; Ungültiges → EingabeFehler. */
export function leseSchadenFilter(roh: Record<string, unknown>): SchadenFilter {
  const text = (k: string) => (typeof roh[k] === "string" ? (roh[k] as string).trim() : "");
  const fehler: Record<string, string> = {};
  const f: SchadenFilter = {};
  const status = text("status");
  if (status) {
    if (status === "offen" || status === "abgeschlossen" || (SCHADEN_STATUS as readonly string[]).includes(status)) f.status = status as SchadenFilter["status"];
    else fehler.status = `Bitte offen, abgeschlossen oder ${SCHADEN_STATUS.join(", ")} angeben.`;
  }
  const dringlichkeit = text("dringlichkeit");
  if (dringlichkeit) {
    if ((DRINGLICHKEITEN as readonly string[]).includes(dringlichkeit)) f.dringlichkeit = dringlichkeit as Dringlichkeit;
    else fehler.dringlichkeit = `Bitte ${DRINGLICHKEITEN.join(", ")} angeben.`;
  }
  const ort = { ort: text("ort"), wohnobjektId: text("wohnobjekt"), wohnungId: text("wohnung") };
  if (ort.ort || ort.wohnobjektId || ort.wohnungId) {
    try {
      f.ort = leseFinanzOrt(ort);
    } catch {
      fehler.ort = "Höchstens ein Ort: wohnobjekt oder wohnung (Id).";
    }
  }
  if (text("mietverhaeltnis")) f.mietverhaeltnisId = text("mietverhaeltnis");
  if (/^\d{1,6}$/.test(text("seite"))) f.seite = Number(text("seite"));
  if (Object.keys(fehler).length > 0) throw new EingabeFehler(fehler, Object.values(fehler)[0]);
  return f;
}
