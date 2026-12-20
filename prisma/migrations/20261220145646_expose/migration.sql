-- CreateEnum
CREATE TYPE "EnergieausweisArt" AS ENUM ('BEDARF', 'VERBRAUCH');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "DokumentKategorie" ADD VALUE 'FOTO';
ALTER TYPE "DokumentKategorie" ADD VALUE 'GRUNDRISS';
ALTER TYPE "DokumentKategorie" ADD VALUE 'EXPOSE';

-- CreateTable
CREATE TABLE "Energieausweis" (
    "id" TEXT NOT NULL,
    "wohnobjektId" TEXT,
    "wohnungId" TEXT,
    "liegtVor" BOOLEAN NOT NULL DEFAULT true,
    "art" "EnergieausweisArt",
    "kennwert" DECIMAL(7,1),
    "energietraeger" TEXT,
    "baujahr" INTEGER,
    "effizienzklasse" TEXT,
    "gueltigBis" DATE,
    "notiz" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Energieausweis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Expose" (
    "id" TEXT NOT NULL,
    "wohnungId" TEXT NOT NULL,
    "ueberschrift" TEXT,
    "beschreibung" TEXT,
    "ausstattungText" TEXT,
    "lageText" TEXT,
    "sonstiges" TEXT,
    "merkmale" TEXT[],
    "freieMerkmale" TEXT[],
    "kaltmieteCent" INTEGER,
    "nebenkostenCent" INTEGER,
    "kautionCent" INTEGER,
    "freiAb" DATE,
    "kontaktName" TEXT,
    "kontaktEmail" TEXT,
    "kontaktTelefon" TEXT,
    "rundgangUrl" TEXT,
    "fotoReihenfolge" TEXT[],
    "titelbildId" TEXT,
    "grundrissId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Expose_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Energieausweis_wohnobjektId_key" ON "Energieausweis"("wohnobjektId");

-- CreateIndex
CREATE UNIQUE INDEX "Energieausweis_wohnungId_key" ON "Energieausweis"("wohnungId");

-- CreateIndex
CREATE UNIQUE INDEX "Expose_wohnungId_key" ON "Expose"("wohnungId");

-- AddForeignKey
ALTER TABLE "Energieausweis" ADD CONSTRAINT "Energieausweis_wohnobjektId_fkey" FOREIGN KEY ("wohnobjektId") REFERENCES "Wohnobjekt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Energieausweis" ADD CONSTRAINT "Energieausweis_wohnungId_fkey" FOREIGN KEY ("wohnungId") REFERENCES "Wohnung"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Expose" ADD CONSTRAINT "Expose_wohnungId_fkey" FOREIGN KEY ("wohnungId") REFERENCES "Wohnung"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Genau ein Ort: Wohnobjekt oder (bei Häusern) die Einheit; das Gebäude prüft der Dienst.
ALTER TABLE "Energieausweis" ADD CONSTRAINT "Energieausweis_genau_ein_ort" CHECK (num_nonnulls("wohnobjektId", "wohnungId") = 1);

-- Ohne vorliegenden Ausweis keine Angaben daraus; Kennwert und Baujahr plausibel, Klasse aus der Skala A+ bis H.
ALTER TABLE "Energieausweis" ADD CONSTRAINT "Energieausweis_angaben" CHECK (
  ("liegtVor" OR num_nonnulls("art", "kennwert", "energietraeger", "baujahr", "effizienzklasse", "gueltigBis") = 0)
  AND ("kennwert" IS NULL OR "kennwert" >= 0)
  AND ("baujahr" IS NULL OR "baujahr" BETWEEN 1000 AND 2200)
  AND ("effizienzklasse" IS NULL OR "effizienzklasse" IN ('A+', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'))
);

-- Beträge im Exposé nicht negativ.
ALTER TABLE "Expose" ADD CONSTRAINT "Expose_betraege" CHECK (
  ("kaltmieteCent" IS NULL OR "kaltmieteCent" >= 0)
  AND ("nebenkostenCent" IS NULL OR "nebenkostenCent" >= 0)
  AND ("kautionCent" IS NULL OR "kautionCent" >= 0)
);
