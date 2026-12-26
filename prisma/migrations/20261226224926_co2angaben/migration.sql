-- Paket „co2angaben“, rein ergänzend: Entscheidung „trifft nicht zu“ zu den CO2-Angaben einer Nebenkostenabrechnung.
-- (Die von Prisma vorgeschlagenen DROP INDEX auf die Teil-Indizes von "Vertragsunterschrift" sind entfernt.)
ALTER TABLE "Abrechnung" ADD COLUMN     "co2AusnahmeGrund" TEXT,
ADD COLUMN     "co2AusnahmeText" TEXT;
