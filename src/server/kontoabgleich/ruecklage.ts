// Rücklagenanteile laut Kontoauszug (Paket „konto“) für die Regel in `src/lib/steuer/ruecklage.ts`: je Einheit die
// Summe der Anteile aus gebuchten bzw. verknüpften Hausgeld-Zahlungen des Jahres. Gezählt wird nur, solange die
// Hausgeld-Buchung noch besteht; das Jahr ist das Jahr dieser Buchung (`jahrVon`). Ohne Akteur: Die Aufrufer geben
// nur Einheiten aus der Sicht herein.

import { jahrVon } from "@/lib/belege/jahr";
import { db } from "@/server/db";

export async function ruecklageAusKontoauszug(wohnungIds: readonly string[], jahr: number): Promise<Map<string, { cent: number; zahlungen: number }>> {
  const ergebnis = new Map<string, { cent: number; zahlungen: number }>();
  if (wohnungIds.length === 0) return ergebnis;
  const umsaetze = await db.kontoumsatz.findMany({
    where: { wohnungId: { in: [...wohnungIds] }, status: { in: ["GEBUCHT", "VERKNUEPFT"] }, ruecklageCent: { not: null } },
    select: { id: true, wohnungId: true, ruecklageCent: true, buchungIds: true, anteile: { select: { buchungId: true, betragCent: true } } },
  });
  if (umsaetze.length === 0) return ergebnis;
  const buchungen = await db.buchung.findMany({
    // Paket „konto2“: nur steuerrelevante Hausgeld-Ausgaben (wie die Zahl, gegen die „vollständig“ geprüft wird)
    where: { id: { in: umsaetze.flatMap((u) => u.buchungIds) }, kategorie: "HAUSGELD", art: "AUSGABE", steuerrelevant: true },
    select: { id: true, wohnungId: true, datum: true, betragCent: true },
  });
  const je = new Map(buchungen.map((b) => [b.id, b]));
  const gezaehlt = new Map<string, { wohnungId: string; betragCent: number; summe: number; kleinster: number }>();
  for (const u of umsaetze) {
    const b = u.buchungIds.map((id) => je.get(id)).find((x) => x && x.wohnungId === u.wohnungId);
    if (!b || jahrVon(b.datum) !== jahr) continue;
    const alt = ergebnis.get(u.wohnungId!) ?? { cent: 0, zahlungen: 0 };
    ergebnis.set(u.wohnungId!, { cent: alt.cent + u.ruecklageCent!, zahlungen: alt.zahlungen });
    const teil = u.anteile.find((a) => a.buchungId === b.id)?.betragCent ?? b.betragCent;
    const g = gezaehlt.get(b.id) ?? { wohnungId: u.wohnungId!, betragCent: b.betragCent, summe: 0, kleinster: teil };
    gezaehlt.set(b.id, { ...g, summe: g.summe + teil, kleinster: Math.min(g.kleinster, teil) });
  }
  // Paket „abgleich“: gezählt werden Buchungen, nicht Umsätze – eine Jahresbuchung mit vier Raten ist eine Zahlung, und erst,
  // wenn kein Rest in Höhe einer weiteren Rate offen ist (sonst fehlt noch ein Rücklagenanteil).
  for (const g of gezaehlt.values()) if (g.betragCent - g.summe < g.kleinster) ergebnis.get(g.wohnungId)!.zahlungen++;
  return ergebnis;
}
