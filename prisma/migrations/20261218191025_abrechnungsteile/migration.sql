-- Paket „Abrechnungsteile“: rein ergänzend (neuer Enum, neue optionale Spalten; vorhandene Daten bleiben unverändert).

-- CreateEnum
CREATE TYPE "AbrechnungsRolle" AS ENUM ('HAUSGELDABRECHNUNG', 'HEIZKOSTENABRECHNUNG', 'ANSCHREIBEN', 'BELEG', 'SONSTIGES');

-- AlterTable
ALTER TABLE "Abrechnung" ADD COLUMN     "co2AnteilVermieterCent" INTEGER,
ADD COLUMN     "co2AnteilVermieterProzent" DECIMAL(5,2),
ADD COLUMN     "co2KostenCent" INTEGER,
ADD COLUMN     "messdienst" TEXT,
-- Anteil des Vermieters an den CO2-Kosten in Prozent: 0 bis 100 (prüft zusätzlich der Dienst).
ADD CONSTRAINT "Abrechnung_co2_prozent_bereich" CHECK ("co2AnteilVermieterProzent" IS NULL OR ("co2AnteilVermieterProzent" >= 0 AND "co2AnteilVermieterProzent" <= 100));

-- AlterTable
ALTER TABLE "Abrechnungsposten" ADD COLUMN     "dokumentId" TEXT;

-- AlterTable
ALTER TABLE "Dokument" ADD COLUMN     "abrechnungsRolle" "AbrechnungsRolle",
-- Rolle nur an Dokumenten, die an einer Abrechnung hängen (prüft zusätzlich der Dienst).
ADD CONSTRAINT "Dokument_rolle_nur_an_abrechnung" CHECK ("abrechnungsRolle" IS NULL OR "abrechnungId" IS NOT NULL);

-- CreateIndex
CREATE INDEX "Abrechnungsposten_dokumentId_idx" ON "Abrechnungsposten"("dokumentId");

-- AddForeignKey
ALTER TABLE "Abrechnungsposten" ADD CONSTRAINT "Abrechnungsposten_dokumentId_fkey" FOREIGN KEY ("dokumentId") REFERENCES "Dokument"("id") ON DELETE SET NULL ON UPDATE CASCADE;
