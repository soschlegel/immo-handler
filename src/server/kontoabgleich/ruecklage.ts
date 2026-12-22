// Rücklagenanteile laut Kontoauszug (Paket „konto“) für die Regel in `src/lib/steuer/ruecklage.ts`: je Einheit die
// Summe der Anteile aus gebuchten bzw. verknüpften Hausgeld-Zahlungen des Jahres. Gezählt wird nur, solange die
// Hausgeld-Buchung noch besteht; das Jahr ist das Jahr dieser Buchung (`jahrVon`). Ohne Akteur: Die Aufrufer geben
// nur Einheiten aus der Sicht herein.

import { jahrVon } from "@/lib/belege/jahr";
import { db } from "@/server/db";

export async function ruecklageAusKontoauszug(wohnungIds: readonly string[], jahr: number): Promise<Map<string, number>> {
  const ergebnis = new Map<string, number>();
  if (wohnungIds.length === 0) return ergebnis;
  const umsaetze = await db.kontoumsatz.findMany({
    where: { wohnungId: { in: [...wohnungIds] }, status: { in: ["GEBUCHT", "VERKNUEPFT"] }, ruecklageCent: { not: null } },
    select: { wohnungId: true, ruecklageCent: true, buchungIds: true },
  });
  if (umsaetze.length === 0) return ergebnis;
  const buchungen = await db.buchung.findMany({
    where: { id: { in: umsaetze.flatMap((u) => u.buchungIds) }, kategorie: "HAUSGELD", art: "AUSGABE" },
    select: { id: true, wohnungId: true, datum: true },
  });
  const je = new Map(buchungen.map((b) => [b.id, b]));
  for (const u of umsaetze) {
    const b = u.buchungIds.map((id) => je.get(id)).find((x) => x && x.wohnungId === u.wohnungId);
    if (!b || jahrVon(b.datum) !== jahr) continue;
    ergebnis.set(u.wohnungId!, (ergebnis.get(u.wohnungId!) ?? 0) + u.ruecklageCent!);
  }
  return ergebnis;
}
