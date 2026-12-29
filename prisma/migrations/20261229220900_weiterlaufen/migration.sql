-- Paket „weiterlaufen“: Entscheidungen zum Kündigungstermin am Vertrag (Regel: src/lib/vertraege.ts). Rein ergänzend, Vorgabe wie bisher.
-- AlterTable
ALTER TABLE "Vertrag" ADD COLUMN     "nichtKuendigenTermin" DATE,
ADD COLUMN     "sollWeiterlaufen" BOOLEAN NOT NULL DEFAULT false;
