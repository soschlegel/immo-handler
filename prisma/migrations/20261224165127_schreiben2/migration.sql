-- Paket „schreiben2“ (rein ergänzend): Anrede je Mieter, Anschrift der Einheit, Bankverbindung je Ort, Angaben je Posten.
-- CreateEnum
CREATE TYPE "MieterAnrede" AS ENUM ('HERR', 'FRAU', 'FREI');

-- AlterTable
ALTER TABLE "Abrechnungsposten" ADD COLUMN     "einheitBetragCent" INTEGER,
ADD COLUMN     "mengenEinheit" TEXT,
ADD COLUMN     "zeitEinheit" TEXT;

-- AlterTable
ALTER TABLE "Mieter" ADD COLUMN     "anrede" "MieterAnrede",
ADD COLUMN     "anredeFrei" TEXT,
ADD COLUMN     "anredeNachname" TEXT;

-- AlterTable
ALTER TABLE "Wohnung" ADD COLUMN     "anschriftStrasse" TEXT,
ADD COLUMN     "anschriftZusatz" TEXT;

-- CreateTable
CREATE TABLE "Bankverbindung" (
    "id" TEXT NOT NULL,
    "wohnobjektId" TEXT,
    "wohnungId" TEXT,
    "iban" TEXT NOT NULL,
    "kontoinhaber" TEXT,
    "bank" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Bankverbindung_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Bankverbindung_wohnobjektId_key" ON "Bankverbindung"("wohnobjektId");

-- CreateIndex
CREATE UNIQUE INDEX "Bankverbindung_wohnungId_key" ON "Bankverbindung"("wohnungId");

-- AddForeignKey
ALTER TABLE "Bankverbindung" ADD CONSTRAINT "Bankverbindung_wohnobjektId_fkey" FOREIGN KEY ("wohnobjektId") REFERENCES "Wohnobjekt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bankverbindung" ADD CONSTRAINT "Bankverbindung_wohnungId_fkey" FOREIGN KEY ("wohnungId") REFERENCES "Wohnung"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Genau ein Ort je Bankverbindung; Anrede „frei“ nur mit Text
ALTER TABLE "Bankverbindung" ADD CONSTRAINT "Bankverbindung_genau_ein_ort" CHECK (("wohnobjektId" IS NULL) <> ("wohnungId" IS NULL));
ALTER TABLE "Mieter" ADD CONSTRAINT "Mieter_anrede_frei_text" CHECK ("anrede" IS DISTINCT FROM 'FREI' OR "anredeFrei" IS NOT NULL);
