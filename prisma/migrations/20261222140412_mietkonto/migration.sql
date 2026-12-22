-- CreateEnum
CREATE TYPE "MietstufeGrund" AS ENUM ('VEREINBARUNG', 'MIETSPIEGEL', 'INDEX', 'STAFFEL', 'MODERNISIERUNG', 'SONSTIGES');

-- AlterTable
ALTER TABLE "Abrechnung" ADD COLUMN     "ergebnisFaelligAm" DATE,
ADD COLUMN     "versendetAm" DATE;

-- AlterTable
ALTER TABLE "Mietverhaeltnis" ADD COLUMN     "kontoAb" DATE,
ADD COLUMN     "kontoAnfangssaldoCent" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "mietkontoFuerMieter" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "Mietstufe" (
    "id" TEXT NOT NULL,
    "mietverhaeltnisId" TEXT NOT NULL,
    "gueltigAb" DATE NOT NULL,
    "kaltmieteCent" INTEGER NOT NULL,
    "nebenkostenVorauszahlungCent" INTEGER,
    "grund" "MietstufeGrund" NOT NULL DEFAULT 'VEREINBARUNG',
    "notiz" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Mietstufe_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MietkontoAnpassung" (
    "id" TEXT NOT NULL,
    "mietverhaeltnisId" TEXT NOT NULL,
    "monat" DATE NOT NULL,
    "kaltmieteCent" INTEGER NOT NULL,
    "nebenkostenVorauszahlungCent" INTEGER NOT NULL,
    "grund" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MietkontoAnpassung_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Mietstufe_mietverhaeltnisId_gueltigAb_key" ON "Mietstufe"("mietverhaeltnisId", "gueltigAb");

-- CreateIndex
CREATE UNIQUE INDEX "MietkontoAnpassung_mietverhaeltnisId_monat_key" ON "MietkontoAnpassung"("mietverhaeltnisId", "monat");

-- AddForeignKey
ALTER TABLE "Mietstufe" ADD CONSTRAINT "Mietstufe_mietverhaeltnisId_fkey" FOREIGN KEY ("mietverhaeltnisId") REFERENCES "Mietverhaeltnis"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MietkontoAnpassung" ADD CONSTRAINT "MietkontoAnpassung_mietverhaeltnisId_fkey" FOREIGN KEY ("mietverhaeltnisId") REFERENCES "Mietverhaeltnis"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Paket „mietkonto“: Prüfungen (stehen nicht im Prisma-Schema)
ALTER TABLE "Mietstufe" ADD CONSTRAINT "Mietstufe_betraege" CHECK ("kaltmieteCent" >= 0 AND ("nebenkostenVorauszahlungCent" IS NULL OR "nebenkostenVorauszahlungCent" >= 0));
ALTER TABLE "MietkontoAnpassung" ADD CONSTRAINT "MietkontoAnpassung_betraege" CHECK ("kaltmieteCent" >= 0 AND "nebenkostenVorauszahlungCent" >= 0);
ALTER TABLE "MietkontoAnpassung" ADD CONSTRAINT "MietkontoAnpassung_monatserster" CHECK (EXTRACT(DAY FROM "monat") = 1);

-- Bestand: Die heutige Miete jedes Mietverhältnisses wird zur ersten Stufe ab Mietbeginn (feste Ids, mehrfach
-- ausführbar ohne Doppeltes).
INSERT INTO "Mietstufe" ("id", "mietverhaeltnisId", "gueltigAb", "kaltmieteCent", "nebenkostenVorauszahlungCent", "grund", "geaendertAm")
SELECT 'mst' || substr(md5(mv."id"), 1, 22), mv."id", mv."beginn", mv."kaltmieteCent", mv."nebenkostenVorauszahlungCent", 'VEREINBARUNG', CURRENT_TIMESTAMP
FROM "Mietverhaeltnis" mv
ON CONFLICT DO NOTHING;

-- Bestand: Versanddatum versendeter (und erledigter) Nebenkostenabrechnungen = Tag der letzten Änderung (besser
-- bekannt ist er nicht; in der Abrechnung änderbar).
UPDATE "Abrechnung" SET "versendetAm" = LEAST("geaendertAm"::date, CURRENT_DATE)
WHERE "art" = 'NEBENKOSTEN' AND "status" IN ('VERSENDET', 'ERLEDIGT') AND "versendetAm" IS NULL;
