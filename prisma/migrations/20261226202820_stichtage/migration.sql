-- Paket „stichtage“ (rein ergänzend): Prüfpunkt „Verbrauchserfassung fernablesbar?“ am Wohnobjekt, Entscheidungen zu gesetzlichen
-- Stichtagen an Posten der Abrechnung und der Hauskosten. Die von Prisma vorgeschlagenen DROP INDEX der von Hand angelegten
-- Teil-Indizes (Vertragsunterschrift) sind entfernt.

-- CreateEnum
CREATE TYPE "FernablesbarAntwort" AS ENUM ('JA', 'NEIN', 'UNBEKANNT', 'NICHT_NOETIG');

-- AlterTable
ALTER TABLE "Abrechnungsposten" ADD COLUMN     "stichtagBestaetigt" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "umlagefaehigBis" DATE;

-- AlterTable
ALTER TABLE "Hauskostenposten" ADD COLUMN     "stichtagBestaetigt" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "Wohnobjekt" ADD COLUMN     "fernablesbar" "FernablesbarAntwort",
ADD COLUMN     "fernablesbarAm" DATE,
ADD COLUMN     "fernablesbarNotiz" TEXT,
ADD COLUMN     "fernablesbarQuelle" TEXT,
ADD COLUMN     "verbrauchsinfo" BOOLEAN,
ADD COLUMN     "verbrauchsinfoVon" TEXT;
