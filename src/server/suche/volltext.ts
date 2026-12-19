// SQL-Bausteine der Volltextsuche (Postgres, deutsche Konfiguration). Nur feste Ausdrücke; Eingaben gehen
// immer als Parameter in die Abfragen.
//
// DOKUMENT_VEKTOR und EMAIL_VEKTOR müssen wörtlich den Ausdrücken der Indizes in der Migration
// `20261218204900_suche` entsprechen (bis auf den Tabellen-Alias), sonst nutzt Postgres die GIN-Indizes nicht.

import { Prisma } from "@/generated/prisma/client";
import { likeMuster, MARKE_ENDE, MARKE_START } from "@/lib/suche";
import { db } from "@/server/db";

/** Höchstlänge des ausgelesenen Texts im Vektor und im Auszug (Zeichen). */
export const MAX_TEXT_IM_INDEX = 300_000;

export const DOKUMENT_VEKTOR = Prisma.raw(
  `(setweight(to_tsvector('german'::regconfig, coalesce(d."titel", '') || ' ' || coalesce(d."dateiname", '')), 'A')` +
    ` || setweight(to_tsvector('german'::regconfig, coalesce(d."notiz", '')), 'B')` +
    ` || setweight(to_tsvector('german'::regconfig, left(coalesce(d."text", ''), ${MAX_TEXT_IM_INDEX})), 'D'))`,
);

export const EMAIL_VEKTOR = Prisma.raw(
  `(setweight(to_tsvector('german'::regconfig, coalesce(e."betreff", '')), 'A')` +
    ` || setweight(to_tsvector('german'::regconfig, coalesce(e."von", '')), 'B')` +
    ` || setweight(to_tsvector('german'::regconfig, left(coalesce(e."text", ''), ${MAX_TEXT_IM_INDEX})), 'D'))`,
);

/** Optionen für `ts_headline`: Markierungen aus dem privaten Unicode-Bereich, zwei kurze Ausschnitte. */
export const AUSZUG_OPTIONEN = `StartSel="${MARKE_START}", StopSel="${MARKE_ENDE}", MaxWords=28, MinWords=10, MaxFragments=2, FragmentDelimiter=" … "`;

/** Die Suchanfrage als tsquery (verträgt jede Eingabe, auch Sonderzeichen). */
export function tsquery(text: string): Prisma.Sql {
  return Prisma.sql`websearch_to_tsquery('german'::regconfig, ${text})`;
}

/**
 * Auszug mit markierten Treffern aus `quelle` (SQL-Ausdruck). Die Markierungszeichen werden vorher aus dem
 * Text entfernt, damit gespeicherter Text keine Hervorhebung vortäuschen kann.
 */
export function auszug(quelle: Prisma.Sql, text: string): Prisma.Sql {
  return Prisma.sql`ts_headline('german'::regconfig, translate(left(${quelle}, ${MAX_TEXT_IM_INDEX}), ${MARKE_START + MARKE_ENDE}, ''), ${tsquery(text)}, ${AUSZUG_OPTIONEN})`;
}

/**
 * Trefferbedingung für kleine Tabellen (Stammdaten, Abrechnungen, Buchungen) über einen Text-Ausdruck:
 * Volltext (Wortformen) oder jedes Wort als Teilwort (`ILIKE`, damit auch das angefangene letzte Wort trifft).
 */
export function trifft(ausdruck: Prisma.Sql, text: string, woerter: string[]): Prisma.Sql {
  const teilwoerter =
    woerter.length > 0 ? Prisma.join(woerter.map((w) => Prisma.sql`${ausdruck} ILIKE ${likeMuster(w)}`), " AND ") : Prisma.sql`false`;
  return Prisma.sql`(to_tsvector('german'::regconfig, ${ausdruck}) @@ ${tsquery(text)} OR (${teilwoerter}))`;
}

/**
 * Rang für kleine Tabellen: Volltext-Rang, dazu +1, wenn der Titel mit der ganzen Eingabe beginnt (Präfix).
 */
export function rangEinfach(ausdruck: Prisma.Sql, titel: Prisma.Sql, text: string): Prisma.Sql {
  const praefix = `${text.replace(/[\\%_]/g, "\\$&")}%`;
  return Prisma.sql`(ts_rank(to_tsvector('german'::regconfig, ${ausdruck}), ${tsquery(text)}) + CASE WHEN ${titel} ILIKE ${praefix} THEN 1 ELSE 0 END)`;
}

/** `spalte = ANY(ids)`; leere Liste → false. */
export function inListe(spalte: Prisma.Sql, ids: string[]): Prisma.Sql {
  return ids.length > 0 ? Prisma.sql`${spalte} = ANY(${ids}::text[])` : Prisma.sql`false`;
}

/**
 * Kleine Tabelle mit Volltext oder Teilwort über `ausdruck`. `sql` bekommt Bedingung und Rang und liefert die
 * Abfrage (mit `rang` und `datum`).
 */
export async function einfacheAbfrage<Z>(
  k: { text: string; woerter: string[] },
  ausdruck: string,
  titel: string,
  sql: (bedingung: Prisma.Sql, rang: Prisma.Sql) => Prisma.Sql,
) {
  const a = Prisma.raw(ausdruck);
  return db.$queryRaw<(Z & { id: string; rang: number; datum: Date | null })[]>(sql(trifft(a, k.text, k.woerter), rangEinfach(a, Prisma.raw(titel), k.text)));
}
