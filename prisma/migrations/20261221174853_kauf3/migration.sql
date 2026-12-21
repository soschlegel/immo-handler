-- CreateEnum
CREATE TYPE "BauteilZustandArt" AS ENUM ('UNBEKANNT', 'GUT', 'MITTELFRISTIG', 'FAELLIG', 'ERNEUERT');

-- CreateEnum
CREATE TYPE "BesichtigungStatus" AS ENUM ('ENTWURF', 'ABGESCHLOSSEN');

-- CreateEnum
CREATE TYPE "UnterlageStatus" AS ENUM ('OFFEN', 'ANGEFORDERT', 'LIEGT_VOR', 'NICHT_NOETIG');

-- CreateEnum
CREATE TYPE "HinweisArt" AS ENUM ('SONDERUMLAGE', 'MASSNAHME', 'RUECKLAGE', 'STREIT', 'RUECKSTAND', 'SONSTIGES');

-- CreateEnum
CREATE TYPE "HinweisStatus" AS ENUM ('NEU', 'GELESEN', 'IN_NOTIZ');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuslesevorschlagArt" ADD VALUE 'SANIERUNG';
ALTER TYPE "AuslesevorschlagArt" ADD VALUE 'WEG_PRUEFUNG';

-- CreateTable
CREATE TABLE "BauteilZustand" (
    "id" TEXT NOT NULL,
    "wohnobjektId" TEXT NOT NULL,
    "bauteil" TEXT NOT NULL,
    "zustand" "BauteilZustandArt" NOT NULL DEFAULT 'UNBEKANNT',
    "erneuertJahr" INTEGER,
    "mengeHundertstel" INTEGER,
    "eigenerBetragCent" INTEGER,
    "gemeinschaft" BOOLEAN,
    "notiz" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BauteilZustand_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RichtwertAnpassung" (
    "id" TEXT NOT NULL,
    "bauteil" TEXT NOT NULL,
    "vonCent" INTEGER NOT NULL,
    "bisCent" INTEGER NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RichtwertAnpassung_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Besichtigung" (
    "id" TEXT NOT NULL,
    "wohnobjektId" TEXT NOT NULL,
    "datum" DATE NOT NULL,
    "teilnehmer" TEXT,
    "eindruck" TEXT,
    "status" "BesichtigungStatus" NOT NULL DEFAULT 'ENTWURF',
    "positionen" JSONB NOT NULL,
    "fragen" JSONB NOT NULL,
    "uebertragen" TEXT[],
    "abgeschlossenAm" TIMESTAMP(3),
    "abgeschlossenVonId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Besichtigung_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Unterlage" (
    "id" TEXT NOT NULL,
    "wohnobjektId" TEXT NOT NULL,
    "schluessel" TEXT NOT NULL,
    "status" "UnterlageStatus" NOT NULL DEFAULT 'OFFEN',
    "dokumentId" TEXT,
    "notiz" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Unterlage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UnterlagenHinweis" (
    "id" TEXT NOT NULL,
    "wohnobjektId" TEXT NOT NULL,
    "vorschlagId" TEXT,
    "dokumentId" TEXT,
    "art" "HinweisArt" NOT NULL,
    "text" TEXT NOT NULL,
    "zitat" TEXT,
    "stelle" TEXT,
    "jahr" INTEGER,
    "betragCent" INTEGER,
    "status" "HinweisStatus" NOT NULL DEFAULT 'NEU',
    "szenarioIds" TEXT[],
    "erledigtVonId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UnterlagenHinweis_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "BauteilZustand_wohnobjektId_bauteil_key" ON "BauteilZustand"("wohnobjektId", "bauteil");

-- CreateIndex
CREATE UNIQUE INDEX "RichtwertAnpassung_bauteil_key" ON "RichtwertAnpassung"("bauteil");

-- CreateIndex
CREATE INDEX "Besichtigung_wohnobjektId_idx" ON "Besichtigung"("wohnobjektId");

-- CreateIndex
CREATE UNIQUE INDEX "Unterlage_wohnobjektId_schluessel_key" ON "Unterlage"("wohnobjektId", "schluessel");

-- CreateIndex
CREATE INDEX "UnterlagenHinweis_wohnobjektId_idx" ON "UnterlagenHinweis"("wohnobjektId");

-- AddForeignKey
ALTER TABLE "BauteilZustand" ADD CONSTRAINT "BauteilZustand_wohnobjektId_fkey" FOREIGN KEY ("wohnobjektId") REFERENCES "Wohnobjekt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Besichtigung" ADD CONSTRAINT "Besichtigung_wohnobjektId_fkey" FOREIGN KEY ("wohnobjektId") REFERENCES "Wohnobjekt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Unterlage" ADD CONSTRAINT "Unterlage_wohnobjektId_fkey" FOREIGN KEY ("wohnobjektId") REFERENCES "Wohnobjekt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UnterlagenHinweis" ADD CONSTRAINT "UnterlagenHinweis_wohnobjektId_fkey" FOREIGN KEY ("wohnobjektId") REFERENCES "Wohnobjekt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Paket „kauf3“: Prüfungen, die nicht im Prisma-Schema stehen
ALTER TABLE "BauteilZustand" ADD CONSTRAINT "BauteilZustand_bauteil" CHECK ("bauteil" ~ '^[a-z_]{2,40}$');
ALTER TABLE "BauteilZustand" ADD CONSTRAINT "BauteilZustand_jahr" CHECK ("erneuertJahr" IS NULL OR ("erneuertJahr" >= 1800 AND "erneuertJahr" <= 2200));
ALTER TABLE "BauteilZustand" ADD CONSTRAINT "BauteilZustand_menge" CHECK ("mengeHundertstel" IS NULL OR ("mengeHundertstel" > 0 AND "mengeHundertstel" <= 100000000));
ALTER TABLE "BauteilZustand" ADD CONSTRAINT "BauteilZustand_betrag" CHECK ("eigenerBetragCent" IS NULL OR ("eigenerBetragCent" >= 0 AND "eigenerBetragCent" <= 10000000000));
ALTER TABLE "RichtwertAnpassung" ADD CONSTRAINT "RichtwertAnpassung_bauteil" CHECK ("bauteil" ~ '^[a-z_]{2,40}$');
ALTER TABLE "RichtwertAnpassung" ADD CONSTRAINT "RichtwertAnpassung_spanne" CHECK ("vonCent" >= 0 AND "vonCent" <= "bisCent" AND "bisCent" <= 1000000000);
-- abgeschlossen genau dann, wenn ein Abschlusszeitpunkt gesetzt ist
ALTER TABLE "Besichtigung" ADD CONSTRAINT "Besichtigung_abschluss" CHECK (("status" = 'ABGESCHLOSSEN') = ("abgeschlossenAm" IS NOT NULL));
ALTER TABLE "Unterlage" ADD CONSTRAINT "Unterlage_schluessel" CHECK ("schluessel" ~ '^[a-z_]{2,40}$');
ALTER TABLE "UnterlagenHinweis" ADD CONSTRAINT "UnterlagenHinweis_betrag" CHECK ("betragCent" IS NULL OR ("betragCent" >= 0 AND "betragCent" <= 10000000000));
ALTER TABLE "UnterlagenHinweis" ADD CONSTRAINT "UnterlagenHinweis_jahr" CHECK ("jahr" IS NULL OR ("jahr" >= 1900 AND "jahr" <= 2200));
