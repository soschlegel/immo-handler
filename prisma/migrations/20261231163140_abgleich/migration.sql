-- Paket „abgleich“: angerechnete Anteile je Verknüpfung Kontoumsatz–Buchung; Zahl der automatisch verknüpften Umsätze
-- AlterTable
ALTER TABLE "Kontoimport" ADD COLUMN     "verknuepft" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "KontoumsatzAnteil" (
    "id" TEXT NOT NULL,
    "umsatzId" TEXT NOT NULL,
    "buchungId" TEXT NOT NULL,
    "betragCent" INTEGER NOT NULL,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KontoumsatzAnteil_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "KontoumsatzAnteil_buchungId_idx" ON "KontoumsatzAnteil"("buchungId");

-- CreateIndex
CREATE UNIQUE INDEX "KontoumsatzAnteil_umsatzId_buchungId_key" ON "KontoumsatzAnteil"("umsatzId", "buchungId");

-- AddForeignKey
ALTER TABLE "KontoumsatzAnteil" ADD CONSTRAINT "KontoumsatzAnteil_umsatzId_fkey" FOREIGN KEY ("umsatzId") REFERENCES "Kontoumsatz"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KontoumsatzAnteil" ADD CONSTRAINT "KontoumsatzAnteil_buchungId_fkey" FOREIGN KEY ("buchungId") REFERENCES "Buchung"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Bedingung, die nicht im Prisma-Schema steht
ALTER TABLE "KontoumsatzAnteil" ADD CONSTRAINT "KontoumsatzAnteil_betrag_check" CHECK ("betragCent" > 0);

-- DATENUEBERNAHME ANFANG (Test: src/server/kontoabgleich/anteile-uebernahme.db.test.ts)
-- Bestehende Verknüpfungen (Kontoumsatz.buchungIds) bekommen ihre Anteile: aufgeteilte Umsätze je Zeile, Darlehensraten
-- Zins und Tilgung getrennt (falls bekannt), sonst der Reihe nach bis zum Betrag des Umsatzes; nie mehr als die Buchung.
-- Verweise auf gelöschte Buchungen fallen weg.
WITH paare AS (
  -- aufgeteilt: jede Zeile mit ihren Buchungen
  SELECT u."id" AS umsatz, 'z' || z.nr AS gruppe, (z.zeile->>'betragCent')::int AS soll, b.id AS buchung, b.nr AS nr
  FROM "Kontoumsatz" u
  CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(u."vorschlag"->'aufteilung'->'zeilen') = 'array' THEN u."vorschlag"->'aufteilung'->'zeilen' ELSE '[]'::jsonb END) WITH ORDINALITY AS z(zeile, nr)
  CROSS JOIN LATERAL jsonb_array_elements_text(CASE WHEN jsonb_typeof(z.zeile->'buchungIds') = 'array' THEN z.zeile->'buchungIds' ELSE '[]'::jsonb END) WITH ORDINALITY AS b(id, nr)
  WHERE u."status" IN ('GEBUCHT', 'VERKNUEPFT') AND b.id = ANY(u."buchungIds")
  UNION ALL
  -- alle anderen
  SELECT u."id",
    CASE WHEN u."vorschlag"->>'art' = 'DARLEHEN' AND k."kategorie"::text = 'DARLEHENSZINSEN' AND u."vorschlag"->'ziel'->>'zinsCent' IS NOT NULL THEN 'zins'
         WHEN u."vorschlag"->>'art' = 'DARLEHEN' AND k."kategorie"::text = 'TILGUNG' AND u."vorschlag"->'ziel'->>'tilgungCent' IS NOT NULL THEN 'tilgung'
         ELSE 'alles' END,
    CASE WHEN u."vorschlag"->>'art' = 'DARLEHEN' AND k."kategorie"::text = 'DARLEHENSZINSEN' AND u."vorschlag"->'ziel'->>'zinsCent' IS NOT NULL THEN (u."vorschlag"->'ziel'->>'zinsCent')::int
         WHEN u."vorschlag"->>'art' = 'DARLEHEN' AND k."kategorie"::text = 'TILGUNG' AND u."vorschlag"->'ziel'->>'tilgungCent' IS NOT NULL THEN (u."vorschlag"->'ziel'->>'tilgungCent')::int
         ELSE abs(u."betragCent") END,
    b.id, b.nr
  FROM "Kontoumsatz" u
  CROSS JOIN LATERAL unnest(u."buchungIds") WITH ORDINALITY AS b(id, nr)
  JOIN "Buchung" k ON k."id" = b.id
  WHERE u."status" IN ('GEBUCHT', 'VERKNUEPFT')
    AND NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(u."vorschlag"->'aufteilung'->'zeilen') = 'array' THEN u."vorschlag"->'aufteilung'->'zeilen' ELSE '[]'::jsonb END) AS z(zeile)
      WHERE jsonb_typeof(z.zeile->'buchungIds') = 'array' AND z.zeile->'buchungIds' ? b.id
    )
), anteile AS (
  SELECT p.umsatz, p.buchung,
    LEAST(k."betragCent", GREATEST(0, p.soll - COALESCE(SUM(k."betragCent") OVER (PARTITION BY p.umsatz, p.gruppe ORDER BY p.nr ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING), 0))) AS cent
  FROM paare p
  JOIN "Buchung" k ON k."id" = p.buchung
)
INSERT INTO "KontoumsatzAnteil" ("id", "umsatzId", "buchungId", "betragCent")
SELECT gen_random_uuid()::text, umsatz, buchung, cent::int FROM anteile WHERE cent > 0
ON CONFLICT DO NOTHING;
-- DATENUEBERNAHME ENDE
