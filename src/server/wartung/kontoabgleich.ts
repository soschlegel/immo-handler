// Kontoabgleich aufräumen (Paket „konto“, täglich im Worker):
// 1. Offene Vorschläge, die älter als 90 Tage sind: Gegenseite, Verwendungszweck und IBAN (Hash, Maske) werden
//    gelöscht, der Vorschlag auf Art und Ziel gekürzt (Code „inhalt_geloescht“); der Umsatz bleibt in der Prüfliste.
// 2. Erledigte Umsätze mit Resten dieser Angaben (sollte nicht vorkommen) werden ebenso gekürzt.
// 3. Verwaiste Einträge: Importe, Umsätze, Regeln und Profile gelöschter Personen; gemerkte Zuordnungen, deren
//    Mietverhältnis, Darlehen bzw. Einheit es nicht mehr gibt (Paket „aufteilen“: auch die Orte jedes Teils).

import { Prisma } from "@/generated/prisma/client";
import type { Vorschlag } from "@/lib/kontoabgleich/typen";
import { db } from "@/server/db";
import { vorschlagOhneInhalt } from "@/server/kontoabgleich/speichern";

export const OFFEN_AUFBEWAHRUNG_TAGE = 90;
const TAG_MS = 24 * 60 * 60 * 1000;
const LEER = { gegenseite: null, verwendungszweck: null, ibanHash: null, ibanMaske: null, gegenseiteHash: null } as const;

export interface KontoWartung {
  gekuerzt: number;
  verwaist: number;
}

export async function raeumeKontoabgleichAuf(jetzt: Date = new Date()): Promise<KontoWartung> {
  const grenze = new Date(jetzt.getTime() - OFFEN_AUFBEWAHRUNG_TAGE * TAG_MS);
  let gekuerzt = 0;
  for (;;) {
    const alt = await db.kontoumsatz.findMany({
      where: { status: "OFFEN", erstelltAm: { lt: grenze }, inhaltGeloeschtAm: null },
      select: { id: true, vorschlag: true },
      take: 500,
    });
    for (const u of alt) {
      const v = u.vorschlag as unknown as Vorschlag | null;
      await db.kontoumsatz.update({
        where: { id: u.id },
        data: { ...LEER, inhaltGeloeschtAm: jetzt, vorschlag: v ? (vorschlagOhneInhalt(v) as unknown as Prisma.InputJsonObject) : Prisma.DbNull },
      });
    }
    gekuerzt += alt.length;
    if (alt.length < 500) break;
  }
  const reste = await db.kontoumsatz.updateMany({
    where: { status: { not: "OFFEN" }, OR: [{ gegenseite: { not: null } }, { verwendungszweck: { not: null } }, { ibanHash: { not: null } }, { ibanMaske: { not: null } }] },
    data: LEER,
  });
  gekuerzt += reste.count;

  // verwaiste Einträge (ohne Fremdschlüssel)
  const nutzer = (await db.user.findMany({ select: { id: true } })).map((u) => u.id);
  let verwaist = 0;
  verwaist += (await db.kontoimport.deleteMany({ where: { nutzerId: { notIn: nutzer } } })).count;
  verwaist += (await db.kontoRegel.deleteMany({ where: { nutzerId: { notIn: nutzer } } })).count;
  verwaist += (await db.kontoProfil.deleteMany({ where: { nutzerId: { notIn: nutzer } } })).count;
  const z = await db.kontoZuordnung.findMany({ select: { id: true, mietverhaeltnisId: true, darlehenId: true, wohnungId: true, wohnobjektId: true } });
  // Paket „aufteilen“: auch die Orte der Teile einer Aufteilung
  const teile = await db.kontoZuordnungTeil.findMany({ select: { zuordnungId: true, wohnungId: true, wohnobjektId: true } });
  for (const t of teile) z.push({ id: t.zuordnungId, mietverhaeltnisId: null, darlehenId: null, wohnungId: t.wohnungId, wohnobjektId: t.wohnobjektId });
  if (z.length > 0) {
    const [mvs, dls, ws, os] = await Promise.all([
      db.mietverhaeltnis.findMany({ where: { id: { in: z.flatMap((x) => (x.mietverhaeltnisId ? [x.mietverhaeltnisId] : [])) } }, select: { id: true } }),
      db.darlehen.findMany({ where: { id: { in: z.flatMap((x) => (x.darlehenId ? [x.darlehenId] : [])) } }, select: { id: true } }),
      db.wohnung.findMany({ where: { id: { in: z.flatMap((x) => (x.wohnungId ? [x.wohnungId] : [])) } }, select: { id: true } }),
      db.wohnobjekt.findMany({ where: { id: { in: z.flatMap((x) => (x.wohnobjektId ? [x.wohnobjektId] : [])) } }, select: { id: true } }),
    ]);
    const da = new Set([...mvs, ...dls, ...ws, ...os].map((x) => x.id));
    const weg = z
      .filter((x) => [x.mietverhaeltnisId, x.darlehenId, x.wohnungId, x.wohnobjektId].some((id) => id !== null && !da.has(id)))
      .map((x) => x.id);
    if (weg.length > 0) weg.splice(0, weg.length, ...new Set(weg));
    if (weg.length > 0) verwaist += (await db.kontoZuordnung.deleteMany({ where: { id: { in: weg } } })).count;
  }
  return { gekuerzt, verwaist };
}
