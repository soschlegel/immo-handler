-- Paket „nacharbeit6“, rein ergänzend: Lesestand und Neuigkeiten zu Schadensmeldungen, Notfall laut Mieter, Herkunft einer
-- Einnahme zum Schaden, Reihenfolge beider Kündigungen, im Schreiben genanntes Mietende.

-- CreateEnum
CREATE TYPE "SchadenEinnahmeRolle" AS ENUM ('VERSICHERUNG', 'MIETER', 'SONSTIGES');

-- AlterTable
ALTER TABLE "Buchung" ADD COLUMN     "schadenRolle" "SchadenEinnahmeRolle";

-- AlterTable
ALTER TABLE "Kuendigung" ADD COLUMN     "bestaetigtUm" TIMESTAMP(3),
ADD COLUMN     "bestaetigungEnde" DATE,
ADD COLUMN     "vorigesAusAnderer" BOOLEAN;

-- AlterTable
ALTER TABLE "Schaden" ADD COLUMN     "neuesFuerMieterAm" TIMESTAMP(3),
ADD COLUMN     "notfallGemeldet" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "vorgangAm" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "SchadenGesehen" (
    "schadenId" TEXT NOT NULL,
    "nutzerId" TEXT NOT NULL,
    "bisAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SchadenGesehen_pkey" PRIMARY KEY ("schadenId","nutzerId")
);

-- CreateIndex
CREATE INDEX "SchadenGesehen_nutzerId_idx" ON "SchadenGesehen"("nutzerId");

-- AddForeignKey
ALTER TABLE "SchadenGesehen" ADD CONSTRAINT "SchadenGesehen_schadenId_fkey" FOREIGN KEY ("schadenId") REFERENCES "Schaden"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchadenGesehen" ADD CONSTRAINT "SchadenGesehen_nutzerId_fkey" FOREIGN KEY ("nutzerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
