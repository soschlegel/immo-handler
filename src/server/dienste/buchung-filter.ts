// Filter der Buchungsliste: Jahr, Ort, Art, Kategorie, steuerrelevant, ohne Beleg (Paket „beleg“), Seite. Lesen aus Abfrageparametern
// (Seite /finanzen, REST, MCP) und Umsetzen in eine Prisma-Bedingung. Reine Funktionen.

import type { Prisma } from "@/generated/prisma/client";
import { istBuchungsArt, istBuchungsKategorie, type BuchungsArt, type BuchungsKategorie } from "@/lib/finanzen";
import { OHNE_BELEG_BEDINGUNG } from "@/lib/belege/ohne-beleg";
import { BESTAND_OBJEKT_ODER_WOHNUNG } from "@/server/access/bestand";
import { EingabeFehler } from "@/server/access/fehler";
import { finanzOrtFelder, leseFinanzOrt, type FinanzOrt } from "./finanz-ort";
import { MELDUNG_JAHR } from "./finanz-schemata";

export interface BuchungFilter {
  jahr?: number;
  /** genau dieser Ort (bei einem Wohnobjekt nur die Buchungen am Objekt, nicht die seiner Wohnungen) */
  ort?: FinanzOrt;
  art?: BuchungsArt;
  kategorie?: BuchungsKategorie;
  steuerrelevant?: boolean;
  /** Paket „beleg“: nur Ausgaben ohne Beleg (dieselbe Regel wie die Lücken der Jahresmappe, `src/lib/belege/ohne-beleg.ts`) */
  ohneBeleg?: boolean;
  /** Filter „Eigentümer“ (Paket „eigentuemer“): Buchungen an diesen Einheiten bzw. am Objekt dieser Wohnobjekte */
  eigentum?: { wohnungIds: string[]; wohnobjektIds: string[] };
  seite?: number;
  proSeite?: number;
  /** statt `seite`: ab diesem Eintrag (REST/MCP, Paket „pflege3“) */
  offset?: number;
}

/** Datumsbereich eines Kalenderjahres (für @db.Date). */
export function jahrBereich(jahr: number) {
  return { gte: new Date(Date.UTC(jahr, 0, 1)), lt: new Date(Date.UTC(jahr + 1, 0, 1)) };
}

export function buchungBedingung(f: BuchungFilter): Prisma.BuchungWhereInput {
  return {
    ...(f.jahr !== undefined ? { datum: jahrBereich(f.jahr) } : {}),
    ...(f.ort ? finanzOrtFelder(f.ort) : {}),
    ...(f.art ? { art: f.art } : {}),
    ...(f.kategorie ? { kategorie: f.kategorie } : {}),
    ...(f.steuerrelevant !== undefined ? { steuerrelevant: f.steuerrelevant } : {}),
    // Ohne Ort nur Bestand (Paket „kaufrechner“: Summen der Finanzen ohne Kaufkandidaten und verworfene Objekte).
    AND: [
      ...(f.ort ? [] : [BESTAND_OBJEKT_ODER_WOHNUNG]),
      ...(f.ohneBeleg ? [OHNE_BELEG_BEDINGUNG] : []),
      ...(f.eigentum
        ? [{ OR: [{ wohnungId: { in: f.eigentum.wohnungIds } }, { wohnungId: null, wohnobjektId: { in: f.eigentum.wohnobjektIds } }] }]
        : []),
    ],
  };
}

/**
 * Liest Filter aus Texten (`jahr`, `ort` als „wohnung:id“ oder `wohnobjekt`/`wohnung` als Id, `art`, `kategorie`,
 * `steuerrelevant` als true/false/ja/nein, `beleg` = „ohne“, `seite`). Leere Werte gelten als nicht gesetzt; Ungültiges → EingabeFehler.
 */
export function leseBuchungFilter(roh: Record<string, unknown>): BuchungFilter {
  const text = (k: string) => (typeof roh[k] === "string" ? (roh[k] as string).trim() : typeof roh[k] === "boolean" ? String(roh[k]) : "");
  const fehler: Record<string, string> = {};
  const f: BuchungFilter = {};

  const jahr = text("jahr");
  if (jahr) {
    if (/^\d{4}$/.test(jahr) && Number(jahr) >= 1900 && Number(jahr) <= 2200) f.jahr = Number(jahr);
    else fehler.jahr = MELDUNG_JAHR;
  }
  const ortAngaben = { ort: text("ort"), wohnobjektId: text("wohnobjekt"), wohnungId: text("wohnung") };
  if (ortAngaben.ort || ortAngaben.wohnobjektId || ortAngaben.wohnungId) {
    try {
      f.ort = leseFinanzOrt(ortAngaben);
    } catch {
      fehler.ort = "Höchstens ein Ort: wohnobjekt oder wohnung (Id).";
    }
  }
  const art = text("art");
  if (art) {
    if (istBuchungsArt(art)) f.art = art;
    else fehler.art = "Bitte EINNAHME oder AUSGABE angeben.";
  }
  const kategorie = text("kategorie");
  if (kategorie) {
    if (istBuchungsKategorie(kategorie)) f.kategorie = kategorie;
    else fehler.kategorie = "Unbekannte Kategorie.";
  }
  const st = text("steuerrelevant").toLowerCase();
  if (st) {
    if (st === "true" || st === "ja") f.steuerrelevant = true;
    else if (st === "false" || st === "nein") f.steuerrelevant = false;
    else fehler.steuerrelevant = "Bitte true oder false angeben.";
  }
  const beleg = text("beleg").toLowerCase();
  if (beleg) {
    if (beleg === "ohne") f.ohneBeleg = true;
    else fehler.beleg = "Bitte „ohne“ angeben (Ausgaben ohne Beleg).";
  }
  const seite = text("seite");
  if (seite && /^\d{1,6}$/.test(seite)) f.seite = Number(seite);

  if (Object.keys(fehler).length > 0) throw new EingabeFehler(fehler, Object.values(fehler)[0]);
  return f;
}
