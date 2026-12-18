// Gemeinsame Helfer der Dienste (nur innerhalb von src/server/dienste verwenden).

import type { z } from "zod";
import { EingabeFehler, KonfliktFehler, NichtGefundenFehler, RegelFehler } from "@/server/access/fehler";
import { feldFehlerAus } from "./schemata";

/** Prüft eine Eingabe gegen ein Schema; wirft EingabeFehler mit Meldungen je Feld. */
export function pruefe<S extends z.ZodType>(schema: S, eingabe: unknown): z.output<S> {
  const ergebnis = schema.safeParse(eingabe);
  if (!ergebnis.success) throw new EingabeFehler(feldFehlerAus(ergebnis.error));
  return ergebnis.data;
}

/** baseVersion muss eine positive ganze Zahl sein. */
export function pruefeVersion(baseVersion: unknown): number {
  const v = typeof baseVersion === "string" ? Number(baseVersion) : baseVersion;
  if (typeof v !== "number" || !Number.isInteger(v) || v < 1) {
    throw new EingabeFehler({ baseVersion: "Die Version fehlt. Bitte die Seite neu laden." });
  }
  return v;
}

/**
 * Wertet das Ergebnis eines `updateMany({ where: { id, version: baseVersion } })` aus:
 * nichts geändert → gibt es das Objekt nicht (404) oder hat jemand anderes inzwischen geändert (409).
 */
export async function pruefeAktualisiert(
  anzahl: number,
  existiert: () => Promise<unknown>,
  nichtGefunden: string,
): Promise<void> {
  if (anzahl > 0) return;
  if (await existiert()) throw new KonfliktFehler();
  throw new NichtGefundenFehler(nichtGefunden);
}

/** true bei Verletzung einer Eindeutigkeit (Prisma P2002). */
export function istDoppelt(fehler: unknown): boolean {
  return typeof fehler === "object" && fehler !== null && (fehler as { code?: string }).code === "P2002";
}

/** [Anzahl, Einzahl, Mehrzahl] */
export type Abhaengigkeit = [number, string, string];

/**
 * Wirft RegelFehler, wenn noch etwas daran hängt, z. B.
 * „Das Wohnobjekt kann nicht gelöscht werden: Es hängen noch 2 Wohnungen und 1 Dokument daran.“
 */
export function pruefeLoeschbar(was: string, abhaengigkeiten: Abhaengigkeit[]): void {
  const teile = abhaengigkeiten
    .filter(([n]) => n > 0)
    .map(([n, einzahl, mehrzahl]) => `${n} ${n === 1 ? einzahl : mehrzahl}`);
  if (teile.length === 0) return;
  const liste = teile.length === 1 ? teile[0] : `${teile.slice(0, -1).join(", ")} und ${teile.at(-1)}`;
  const einzeln = teile.length === 1 && abhaengigkeiten.some(([n]) => n === 1);
  throw new RegelFehler(`${was} kann nicht gelöscht werden: Es ${einzeln ? "hängt" : "hängen"} noch ${liste} daran.`);
}

/** Prisma-Bedingung „aktuell“ (Entwurf Abschnitt 5): Beginn ≤ heute und Ende leer oder ≥ heute. */
export function aktuellBedingung(heute: Date) {
  return { beginn: { lte: heute }, OR: [{ ende: null }, { ende: { gte: heute } }] };
}
