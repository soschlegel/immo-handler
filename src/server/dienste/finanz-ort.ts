// Ort von Darlehen und Buchungen: genau eines von Wohnobjekt oder Wohnung. Wird beim Anlegen gelesen
// (Formular: `ort` = „wohnung:id“; REST/MCP: `wohnobjektId` oder `wohnungId`) und ist danach fest.

import { EingabeFehler, NichtGefundenFehler } from "@/server/access/fehler";
import type { db, Tx } from "@/server/db";

export type FinanzOrtArt = "wohnobjekt" | "wohnung";

export interface FinanzOrt {
  art: FinanzOrtArt;
  id: string;
}

export const MELDUNG_FINANZ_ORT = "Bitte genau einen Ort angeben: Wohnobjekt oder Wohnung.";

function gueltigeId(wert: unknown): string | null {
  return typeof wert === "string" && /^[A-Za-z0-9_-]{1,50}$/.test(wert.trim()) ? wert.trim() : null;
}

const gesetzt = (w: unknown) => w !== undefined && w !== null && w !== "";

/** Ort aus `ort` („wohnobjekt:id“ | „wohnung:id“) oder `wohnobjektId` / `wohnungId`; genau eine Angabe. */
export function leseFinanzOrt(eingabe: unknown): FinanzOrt {
  const e = typeof eingabe === "object" && eingabe !== null ? (eingabe as Record<string, unknown>) : {};
  const kandidaten: { art: FinanzOrtArt; wert: unknown }[] = [];
  if (gesetzt(e.ort)) {
    const [art, id, ...rest] = typeof e.ort === "string" ? e.ort.split(":") : [];
    if ((art === "wohnobjekt" || art === "wohnung") && rest.length === 0) kandidaten.push({ art, wert: id });
    else kandidaten.push({ art: "wohnung", wert: null });
  }
  if (gesetzt(e.wohnobjektId)) kandidaten.push({ art: "wohnobjekt", wert: e.wohnobjektId });
  if (gesetzt(e.wohnungId)) kandidaten.push({ art: "wohnung", wert: e.wohnungId });
  const id = kandidaten.length === 1 ? gueltigeId(kandidaten[0].wert) : null;
  if (!id) throw new EingabeFehler({ ort: MELDUNG_FINANZ_ORT }, MELDUNG_FINANZ_ORT);
  return { art: kandidaten[0].art, id };
}

export function finanzOrtFelder(ort: FinanzOrt): { wohnobjektId: string | null; wohnungId: string | null } {
  return ort.art === "wohnobjekt" ? { wohnobjektId: ort.id, wohnungId: null } : { wohnobjektId: null, wohnungId: ort.id };
}

export function finanzOrtVon(x: { wohnobjektId: string | null; wohnungId: string | null }): FinanzOrt {
  return x.wohnobjektId ? { art: "wohnobjekt", id: x.wohnobjektId } : { art: "wohnung", id: x.wohnungId as string };
}

/** Prüft, dass der Ort existiert; wirft NichtGefundenFehler. */
export async function pruefeFinanzOrt(tx: Tx | typeof db, ort: FinanzOrt): Promise<void> {
  const gefunden =
    ort.art === "wohnobjekt"
      ? await tx.wohnobjekt.findUnique({ where: { id: ort.id }, select: { id: true } })
      : await tx.wohnung.findUnique({ where: { id: ort.id }, select: { id: true } });
  if (!gefunden) {
    throw new NichtGefundenFehler(ort.art === "wohnobjekt" ? "Dieses Wohnobjekt gibt es nicht." : "Diese Wohnung gibt es nicht.");
  }
}

/** Prisma-Bedingung „Dokument gehört zum Ort“: Belege einer Buchung (siehe buchungen.ts). */
export function belegBedingung(ort: FinanzOrt) {
  return ort.art === "wohnobjekt"
    ? { wohnobjektId: ort.id }
    : {
        OR: [
          { wohnungId: ort.id },
          { mietverhaeltnis: { wohnungId: ort.id } },
          { abrechnung: { wohnungId: ort.id } },
        ],
      };
}
