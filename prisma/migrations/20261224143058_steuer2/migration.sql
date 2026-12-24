-- CreateEnum
CREATE TYPE "AbschreibungArt" AS ENUM ('GEBAEUDE', 'BEWEGLICH');

-- AlterTable
ALTER TABLE "Abschreibung" ADD COLUMN     "art" "AbschreibungArt" NOT NULL DEFAULT 'GEBAEUDE',
ADD COLUMN     "dokumentId" TEXT,
ADD COLUMN     "nutzungsdauerJahre" INTEGER;

-- AlterTable
ALTER TABLE "Wohnobjekt" ADD COLUMN     "entfernungZehntelKm" INTEGER;

-- CreateTable
CREATE TABLE "KilometersatzAnpassung" (
    "id" TEXT NOT NULL,
    "jahr" INTEGER NOT NULL,
    "centJeKm" INTEGER NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KilometersatzAnpassung_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "KilometersatzAnpassung_jahr_key" ON "KilometersatzAnpassung"("jahr");

-- CreateIndex
CREATE INDEX "Abschreibung_dokumentId_idx" ON "Abschreibung"("dokumentId");

-- AddForeignKey
ALTER TABLE "Abschreibung" ADD CONSTRAINT "Abschreibung_dokumentId_fkey" FOREIGN KEY ("dokumentId") REFERENCES "Dokument"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Paket „steuer2“: Bedingungen (stehen nicht im Prisma-Schema). Die Teil-Indizes „Vertragsunterschrift_vertrag_…_key“
-- stehen nur in der Migration „vertrag“; Prisma schlägt ihr Löschen vor, sie bleiben.
ALTER TABLE "Abschreibung" ADD CONSTRAINT "Abschreibung_nutzungsdauer_nur_beweglich" CHECK (
  ("art" = 'GEBAEUDE' AND "nutzungsdauerJahre" IS NULL) OR ("art" = 'BEWEGLICH' AND "nutzungsdauerJahre" IS NOT NULL AND "nutzungsdauerJahre" BETWEEN 1 AND 50)
);
ALTER TABLE "Wohnobjekt" ADD CONSTRAINT "Wohnobjekt_entfernung_positiv" CHECK ("entfernungZehntelKm" IS NULL OR "entfernungZehntelKm" BETWEEN 1 AND 20000);
ALTER TABLE "KilometersatzAnpassung" ADD CONSTRAINT "KilometersatzAnpassung_werte" CHECK ("centJeKm" BETWEEN 1 AND 500 AND "jahr" BETWEEN 1990 AND 2200);
