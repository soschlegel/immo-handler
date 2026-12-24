-- Paket „nacharbeit3“ (rein ergänzend): Person oder Gesellschaft am Eigentümer und an den Angaben des Betreibers, Begründung
-- einer Ausnahme am Posten der Hauskosten.
-- CreateEnum
CREATE TYPE "Personenart" AS ENUM ('PERSON', 'GESELLSCHAFT');

-- AlterTable
ALTER TABLE "Eigentuemer" ADD COLUMN     "personenart" "Personenart";

-- AlterTable
ALTER TABLE "Hauskostenposten" ADD COLUMN     "ausnahmeBegruendung" TEXT;

-- AlterTable
ALTER TABLE "Vermieterangaben" ADD COLUMN     "personenart" "Personenart";
