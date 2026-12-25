// Zuordnung Kontakt ↔ Wohnobjekt an einer Stelle (Paket „kontakte“). Rechte prüfen die Dienste (kontakte.ts, kontakt-objekte.ts).
//
// Es gilt nur die Tabelle KontaktObjekt. Die abgelösten Spalten `altWohnobjektId` und `altFuerMieter` (in der Datenbank
// „wohnobjektId“ und „fuerMieter“) werden nur MITGEFÜHRT, nie gelesen, um einen Ort zu bestimmen:
//
//   Invariante: `altWohnobjektId` nennt immer eine der Zuordnungen (die älteste) und `altFuerMieter` deren Freigabe;
//   ohne Zuordnung ist sie leer.
//
// Das nützt zweierlei: Die Fassung vor dem Paket zeigt nach einem Zurückrollen jeden Kontakt noch an einem seiner Objekte.
// Und was sie während eines Ausrollens schreibt, fällt auf: Nennt die Spalte ein Objekt ohne Zuordnung oder eine andere
// Freigabe, kann das nur von ihr stammen. `gleicheAlteKontakteAb` (Worker, beim Start und dann jede Minute) übernimmt es.
// Bis dahin bleibt ein solcher Kontakt eingeschränkten Personen verborgen.
//
// „Allgemein“ ist das Kennzeichen `fuerAlleObjekte` (Paket „nacharbeit7“), unabhängig von den Zuordnungen. Zweite Invariante:
//
//   Jeder Kontakt ohne Mietverhältnis hat mindestens eine Zuordnung oder das Kennzeichen (oder beides).
//
// Sonst wäre er an keinem Vorgang wählbar und in keiner Liste zu finden. Deshalb setzt das Lösen der letzten Zuordnung das
// Kennzeichen (nur ADMIN), und ausschalten lässt es sich nur mit einer Zuordnung (kontakt-objekte.ts). Schreibt die Fassung davor
// einen Kontakt ohne Ort, meint sie „allgemein“; `gleicheAlteKontakteAb` setzt dann das Kennzeichen.

import type { Prisma } from "@/generated/prisma/client";
import { ALLGEMEINER_KONTAKT } from "@/server/access/sicht";
import { db, type Tx } from "@/server/db";

/** Felder zum Anlegen eines Kontakts an Objekten (`tx.kontakt.create`); ohne Objekt ein allgemeiner Kontakt („für alle Objekte“). */
export function neueZuordnungen(wohnobjektIds: readonly string[], fuerMieter = false) {
  return {
    fuerAlleObjekte: wohnobjektIds.length === 0,
    altWohnobjektId: wohnobjektIds[0] ?? null,
    altFuerMieter: wohnobjektIds.length > 0 && fuerMieter,
    objekte: { create: wohnobjektIds.map((wohnobjektId) => ({ wohnobjektId, fuerMieter })) },
  };
}

/** Kontakte, die an einem Vorgang dieses Objekts wählbar sind: dem Objekt zugeordnet oder allgemein. */
export function waehlbarAmObjekt(wohnobjektId: string): Prisma.KontaktWhereInput {
  return { OR: [{ objekte: { some: { wohnobjektId } } }, ALLGEMEINER_KONTAKT] };
}

/** Sperrt den Kontakt und liefert seinen Ort; null, wenn es ihn nicht (mehr) gibt. Vor jeder Änderung der Zuordnung. */
export async function sperreKontakt(tx: Tx, id: string) {
  await tx.$queryRaw`SELECT id FROM "Kontakt" WHERE id = ${id} FOR UPDATE`;
  return tx.kontakt.findUnique({
    where: { id },
    select: { rolle: true, name: true, firma: true, email: true, mietverhaeltnisId: true, fuerAlleObjekte: true, objekte: { select: { wohnobjektId: true, fuerMieter: true }, orderBy: ZUERST } },
  });
}

/** Älteste Zuordnung zuerst; bei gleichem Zeitpunkt nach Id, damit die Wahl feststeht. */
export const ZUERST = [{ erstelltAm: "asc" }, { wohnobjektId: "asc" }] as const satisfies Prisma.KontaktObjektOrderByWithRelationInput[];

/**
 * Nach jeder Änderung der Zuordnung: hält beide Invarianten (abgelöste Spalten; ohne Zuordnung das Kennzeichen „für alle Objekte“)
 * und zählt die Version hoch (offene Formulare bekommen den Konflikt-Hinweis).
 */
export async function fuehreZuordnungNach(tx: Tx, id: string): Promise<void> {
  const erste = await tx.kontaktObjekt.findFirst({ where: { kontaktId: id }, orderBy: [...ZUERST] });
  await tx.kontakt.update({
    where: { id },
    data: { altWohnobjektId: erste?.wohnobjektId ?? null, altFuerMieter: erste?.fuerMieter ?? false, ...(erste ? {} : { fuerAlleObjekte: true }), version: { increment: 1 } },
  });
}

/** Übernimmt, was die Fassung davor geschrieben hat (abgelöste Spalten, Kontakte ohne Ort); liefert die Zahl der Kontakte. */
export async function gleicheAlteKontakteAb(): Promise<number> {
  return db.$transaction(async (tx) => {
    // Erst sperren: Ein gleichzeitiger Schreibweg dieser Fassung ändert Zuordnung und Spalten in einer Transaktion.
    const offen = await tx.$queryRaw<{ id: string }[]>`
      SELECT k.id FROM "Kontakt" k
      LEFT JOIN "KontaktObjekt" o ON o."kontaktId" = k.id AND o."wohnobjektId" = k."wohnobjektId"
      WHERE k."wohnobjektId" IS NOT NULL AND (o."kontaktId" IS NULL OR o."fuerMieter" <> k."fuerMieter")
      ORDER BY k.id FOR UPDATE OF k`;
    const ohneOrt = await tx.$executeRaw`
      UPDATE "Kontakt" k SET "fuerAlleObjekte" = true
      WHERE NOT k."fuerAlleObjekte" AND k."mietverhaeltnisId" IS NULL AND k."wohnobjektId" IS NULL
        AND NOT EXISTS (SELECT 1 FROM "KontaktObjekt" o WHERE o."kontaktId" = k.id)`;
    if (offen.length === 0) return ohneOrt;
    const ids = offen.map((x) => x.id);
    const zugeordnet = await tx.$executeRaw`
      INSERT INTO "KontaktObjekt" ("kontaktId", "wohnobjektId", "fuerMieter")
      SELECT id, "wohnobjektId", "fuerMieter" FROM "Kontakt" WHERE id = ANY(${ids}) AND "wohnobjektId" IS NOT NULL
      ON CONFLICT ("kontaktId", "wohnobjektId") DO UPDATE SET "fuerMieter" = EXCLUDED."fuerMieter"
      WHERE "KontaktObjekt"."fuerMieter" <> EXCLUDED."fuerMieter"`;
    return ohneOrt + zugeordnet;
  });
}
