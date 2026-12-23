-- CreateEnum
CREATE TYPE "KontoAufteilRegel" AS ENUM ('GRUNDSTEUER', 'FEST', 'GLEICH', 'WOHNFLAECHE');

-- AlterEnum
ALTER TYPE "KontoZuordnungArt" ADD VALUE 'AUFGETEILT';

-- AlterTable
ALTER TABLE "KontoZuordnung" ADD COLUMN     "kategorie" "BuchungsKategorie",
ADD COLUMN     "regel" "KontoAufteilRegel";

-- CreateTable
CREATE TABLE "KontoZuordnungTeil" (
    "id" TEXT NOT NULL,
    "zuordnungId" TEXT NOT NULL,
    "reihenfolge" INTEGER NOT NULL,
    "wohnobjektId" TEXT,
    "wohnungId" TEXT,
    "promille" INTEGER,

    CONSTRAINT "KontoZuordnungTeil_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "KontoZuordnungTeil_wohnobjektId_idx" ON "KontoZuordnungTeil"("wohnobjektId");

-- CreateIndex
CREATE INDEX "KontoZuordnungTeil_wohnungId_idx" ON "KontoZuordnungTeil"("wohnungId");

-- CreateIndex
CREATE UNIQUE INDEX "KontoZuordnungTeil_zuordnungId_reihenfolge_key" ON "KontoZuordnungTeil"("zuordnungId", "reihenfolge");

-- AddForeignKey
ALTER TABLE "KontoZuordnungTeil" ADD CONSTRAINT "KontoZuordnungTeil_zuordnungId_fkey" FOREIGN KEY ("zuordnungId") REFERENCES "KontoZuordnung"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Paket „aufteilen“: genau ein Ort je Teil, Promille 0–1000; Kategorie und Regel nur an aufgeteilten Zuordnungen
ALTER TABLE "KontoZuordnungTeil" ADD CONSTRAINT "KontoZuordnungTeil_ein_ort" CHECK (("wohnobjektId" IS NULL) <> ("wohnungId" IS NULL));
ALTER TABLE "KontoZuordnungTeil" ADD CONSTRAINT "KontoZuordnungTeil_promille" CHECK ("promille" IS NULL OR ("promille" >= 0 AND "promille" <= 1000));
ALTER TABLE "KontoZuordnung" ADD CONSTRAINT "KontoZuordnung_aufteilung" CHECK (("regel" IS NULL AND "kategorie" IS NULL) OR "art" = 'AUFGETEILT');
