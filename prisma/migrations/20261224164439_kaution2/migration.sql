-- Paket „kaution2“ (rein ergänzend): Kaution als erledigt markieren; Mietzeit beim Versand einer Nebenkostenabrechnung.
-- Die von Prisma erzeugten DROP INDEX der Teil-Indizes an "Vertragsunterschrift" sind entfernt (sie stehen nicht im Schema).

-- AlterTable
ALTER TABLE "Abrechnung" ADD COLUMN     "versandMietzeitBis" DATE,
ADD COLUMN     "versandMietzeitVon" DATE;

-- CreateTable
CREATE TABLE "KautionErledigung" (
    "id" TEXT NOT NULL,
    "mietverhaeltnisId" TEXT NOT NULL,
    "datum" DATE NOT NULL,
    "grund" TEXT NOT NULL,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KautionErledigung_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "KautionErledigung_mietverhaeltnisId_key" ON "KautionErledigung"("mietverhaeltnisId");

-- AddForeignKey
ALTER TABLE "KautionErledigung" ADD CONSTRAINT "KautionErledigung_mietverhaeltnisId_fkey" FOREIGN KEY ("mietverhaeltnisId") REFERENCES "Mietverhaeltnis"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Mietzeit beim Versand: beide Tage oder keiner, in der richtigen Reihenfolge
ALTER TABLE "Abrechnung" ADD CONSTRAINT "Abrechnung_versandMietzeit_check" CHECK (
  ("versandMietzeitVon" IS NULL AND "versandMietzeitBis" IS NULL)
  OR ("versandMietzeitVon" IS NOT NULL AND "versandMietzeitBis" IS NOT NULL AND "versandMietzeitVon" <= "versandMietzeitBis")
);
