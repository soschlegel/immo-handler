// Anteile der Verknüpfungen Kontoumsatz–Buchung (Paket „abgleich“; Rechenregeln in `src/lib/kontoabgleich/anteile.ts`).
// Hier: Rest laden, Anteile unter Zeilensperre schreiben. Jeder Weg, der Buchungen an einen Umsatz hängt (Einlesen,
// Buchen, Verknüpfen, Aufteilen), schreibt sie über `schreibeAnteileInTx`.
//
// Regeln:
// - Summe der Anteile je Buchung höchstens ihr Betrag. Geprüft wird unter `FOR UPDATE` auf den Buchungen (nach Id
//   sortiert), damit zwei gleichzeitige Verknüpfungen denselben Rest nicht doppelt verbrauchen.
// - Von einem Umsatz neu angelegte Buchungen sind sofort ausgeschöpft (Anteil = Betrag).

import { euroText } from "@/lib/geld";
import { restVon, type Anteil } from "@/lib/kontoabgleich/anteile";
import { RegelFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { verlangeOrt } from "@/server/access/sicht";
import { db, type Tx } from "@/server/db";

export const BUCHUNG_UNBEKANNT = "Diese Buchung gibt es nicht.";

/** Summe der Anteile je Buchung (fehlt = nichts verknüpft); eine Abfrage. */
export async function verknuepftJe(client: Tx | typeof db, buchungIds: readonly string[]): Promise<Map<string, number>> {
  if (buchungIds.length === 0) return new Map();
  const g = await client.kontoumsatzAnteil.groupBy({ by: ["buchungId"], where: { buchungId: { in: [...new Set(buchungIds)] } }, _sum: { betragCent: true } });
  return new Map(g.map((x) => [x.buchungId, x._sum.betragCent ?? 0]));
}

/** Angabe „Kontoabgleich“ an einer Buchung (Liste, Einzelansicht, REST/MCP): verknüpft, Rest, Zahl der Umsätze. */
export interface KontoStand {
  verknuepftCent: number;
  restCent: number;
  umsaetze: number;
}

/** Je Buchung mit mindestens einem Umsatz; Buchungen ohne Umsatz fehlen. */
export async function kontoStandFuer(buchungen: readonly { id: string; betragCent: number }[]): Promise<Map<string, KontoStand>> {
  if (buchungen.length === 0) return new Map();
  const g = await db.kontoumsatzAnteil.groupBy({ by: ["buchungId"], where: { buchungId: { in: buchungen.map((b) => b.id) } }, _sum: { betragCent: true }, _count: { _all: true } });
  const je = new Map(g.map((x) => [x.buchungId, x]));
  return new Map(
    buchungen.flatMap((b) => {
      const x = je.get(b.id);
      return x ? [[b.id, { verknuepftCent: x._sum.betragCent ?? 0, restCent: restVon(b.betragCent, x._sum.betragCent ?? 0), umsaetze: x._count._all }] as const] : [];
    }),
  );
}

export interface VerknuepfBuchung {
  id: string;
  wohnobjektId: string | null;
  wohnungId: string | null;
  mietverhaeltnisId: string | null;
  art: "EINNAHME" | "AUSGABE";
  kategorie: string;
  betragCent: number;
  datum: Date;
  beschreibung: string | null;
  steuerrelevant: boolean;
  restCent: number;
}

/**
 * Sperrt die Buchungen (Zeilensperre, nach Id) und liefert sie mit ihrem Rest in der gewünschten Reihenfolge. Eine
 * fehlende Buchung und eine außerhalb der Orte, die die Person ändern darf, gelten gleich als „gibt es nicht“.
 */
export async function sperreBuchungenInTx(tx: Tx, akteur: Akteur, ids: readonly string[]): Promise<VerknuepfBuchung[]> {
  const sortiert = [...new Set(ids)].sort();
  await tx.$queryRaw`SELECT "id" FROM "Buchung" WHERE "id" = ANY(${sortiert}) ORDER BY "id" FOR UPDATE`;
  const roh = await tx.buchung.findMany({
    where: { id: { in: sortiert } },
    select: { id: true, wohnobjektId: true, wohnungId: true, mietverhaeltnisId: true, art: true, kategorie: true, betragCent: true, datum: true, beschreibung: true, steuerrelevant: true },
  });
  if (roh.length !== sortiert.length) throw new RegelFehler("Die vorhandene Buchung gibt es nicht mehr.");
  for (const b of roh) await verlangeOrt(akteur, b, "aendern", BUCHUNG_UNBEKANNT);
  const verknuepft = await verknuepftJe(tx, sortiert);
  const je = new Map(roh.map((b) => [b.id, { ...b, restCent: restVon(b.betragCent, verknuepft.get(b.id) ?? 0) }]));
  return [...new Set(ids)].map((id) => je.get(id)!);
}

/** Schreibt die Anteile eines Umsatzes; `buchungen` kommen aus `sperreBuchungenInTx`. Mehr als der Rest wird abgelehnt. */
export async function schreibeAnteileInTx(tx: Tx, umsatzId: string, anteile: readonly Anteil[], buchungen: readonly VerknuepfBuchung[]): Promise<void> {
  for (const a of anteile) {
    const b = buchungen.find((x) => x.id === a.buchungId);
    if (!b) throw new RegelFehler("Die vorhandene Buchung gibt es nicht mehr.");
    if (a.cent > b.restCent) throw new RegelFehler(meldungUeberRest(a.cent, b.restCent));
  }
  if (anteile.length > 0) await tx.kontoumsatzAnteil.createMany({ data: anteile.map((a) => ({ umsatzId, buchungId: a.buchungId, betragCent: a.cent })) });
}

export const meldungUeberRest = (cent: number, rest: number) =>
  rest === 0 ? "Diese Buchung ist schon ganz mit anderen Umsätzen verknüpft (Rest 0,00 €)." : `Der Anteil ${euroText(cent)} ist höher als der Rest der Buchung (${euroText(rest)}).`;

/** Von diesem Umsatz angelegte Buchungen: Anteil = Betrag. */
export async function schreibeVolleAnteileInTx(tx: Tx, umsatzId: string, buchungIds: readonly string[]): Promise<void> {
  if (buchungIds.length === 0) return;
  const bs = await tx.buchung.findMany({ where: { id: { in: [...buchungIds] } }, select: { id: true, betragCent: true } });
  await tx.kontoumsatzAnteil.createMany({ data: bs.filter((b) => b.betragCent > 0).map((b) => ({ umsatzId, buchungId: b.id, betragCent: b.betragCent })) });
}
