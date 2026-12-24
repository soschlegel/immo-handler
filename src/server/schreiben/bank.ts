// Abweichende Bankverbindungen der Orte aus der Datenbank (Paket „schreiben2“), für die Regel in
// src/lib/schreiben/bankverbindung.ts. Ohne Akteur: Die Dienste prüfen vorher Rechte und geben die IBAN nur an die weiter, die
// sie sehen dürfen (src/server/dienste/bankverbindung.ts); Schreiben nennen sie immer.

import type { Bankangaben, OrtsBank } from "@/lib/schreiben/bankverbindung";
import type { db, Tx } from "@/server/db";

type Client = Tx | typeof db;

const AUSWAHL = { iban: true, kontoinhaber: true, bank: true } as const;

/** Bankverbindungen vieler Einheiten und ihrer Wohnobjekte in einer Abfrage. */
export async function ladeOrtsBanken(client: Client, einheiten: readonly { id: string; wohnobjektId: string }[]): Promise<Map<string, OrtsBank>> {
  const zeilen = einheiten.length
    ? await client.bankverbindung.findMany({
        where: { OR: [{ wohnungId: { in: einheiten.map((e) => e.id) } }, { wohnobjektId: { in: [...new Set(einheiten.map((e) => e.wohnobjektId))] } }] },
        select: { ...AUSWAHL, wohnungId: true, wohnobjektId: true },
      })
    : [];
  const angaben = (z: (typeof zeilen)[number] | undefined): Bankangaben | null => (z ? { iban: z.iban, kontoinhaber: z.kontoinhaber, bank: z.bank } : null);
  return new Map(
    einheiten.map((e) => [e.id, { einheit: angaben(zeilen.find((z) => z.wohnungId === e.id)), objekt: angaben(zeilen.find((z) => z.wohnobjektId === e.wohnobjektId)) }]),
  );
}

/** Bankverbindungen einer Einheit und ihres Wohnobjekts. */
export async function ladeOrtsBank(client: Client, wohnungId: string): Promise<OrtsBank> {
  const w = await client.wohnung.findUnique({ where: { id: wohnungId }, select: { id: true, wohnobjektId: true } });
  return (w ? (await ladeOrtsBanken(client, [w])).get(w.id) : null) ?? { einheit: null, objekt: null };
}
