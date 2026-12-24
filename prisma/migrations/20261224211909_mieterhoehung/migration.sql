-- Paket „mieterhoehung“ (rein ergänzend): Art der Mietanpassung und Indexstand am Mietverhältnis, Mieterhöhungsverlangen und
-- Indexerklärungen, Quelle und Ende der abgesenkten Kappungsgrenze, Begründungsart der Vergleichsmiete.
-- Von Hand entfernt: DROP der beiden Teil-Indizes an "Vertragsunterschrift" (stehen nur in der Migration „vertrag“).
-- CreateEnum
CREATE TYPE "MietanpassungArt" AS ENUM ('VERGLEICHSMIETE', 'INDEXMIETE', 'STAFFELMIETE');

-- CreateEnum
CREATE TYPE "VergleichsmieteBegruendung" AS ENUM ('MIETSPIEGEL', 'QUALIFIZIERTER_MIETSPIEGEL', 'MIETDATENBANK', 'GUTACHTEN', 'VERGLEICHSWOHNUNGEN');

-- CreateEnum
CREATE TYPE "MieterhoehungArt" AS ENUM ('VERGLEICHSMIETE', 'INDEX');

-- CreateEnum
CREATE TYPE "MieterhoehungErgebnis" AS ENUM ('ZUGESTIMMT', 'UEBERNOMMEN', 'ABGELEHNT', 'ZURUECKGEZOGEN');

-- AlterEnum
ALTER TYPE "MietstufeGrund" ADD VALUE 'VERGLEICHSMIETE';

-- AlterTable
ALTER TABLE "Wohnobjekt" ADD COLUMN     "kappungsgrenzeBis" DATE,
ADD COLUMN     "kappungsgrenzeQuelle" TEXT,
ADD COLUMN     "vergleichsmieteBegruendung" "VergleichsmieteBegruendung";

-- AlterTable
ALTER TABLE "Wohnung" ADD COLUMN     "vergleichsmieteBegruendung" "VergleichsmieteBegruendung";

-- CreateTable
CREATE TABLE "Mietanpassung" (
    "id" TEXT NOT NULL,
    "mietverhaeltnisId" TEXT NOT NULL,
    "art" "MietanpassungArt" NOT NULL DEFAULT 'VERGLEICHSMIETE',
    "indexMonat" DATE,
    "indexWertZehntel" INTEGER,
    "indexBasisjahr" INTEGER,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Mietanpassung_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Mieterhoehung" (
    "id" TEXT NOT NULL,
    "mietverhaeltnisId" TEXT NOT NULL,
    "art" "MieterhoehungArt" NOT NULL,
    "datum" DATE NOT NULL,
    "zugangAngenommen" DATE NOT NULL,
    "zugangAm" DATE,
    "wirksamAb" DATE NOT NULL,
    "fristBis" DATE,
    "bisherCent" INTEGER NOT NULL,
    "neuCent" INTEGER NOT NULL,
    "grundlage" JSONB NOT NULL,
    "dokumentId" TEXT,
    "versendetAm" DATE,
    "versandWeg" "VersandWeg",
    "ergebnis" "MieterhoehungErgebnis",
    "ergebnisAm" DATE,
    "mietstufeId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Mieterhoehung_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Mietanpassung_mietverhaeltnisId_key" ON "Mietanpassung"("mietverhaeltnisId");

-- CreateIndex
CREATE UNIQUE INDEX "Mieterhoehung_mietstufeId_key" ON "Mieterhoehung"("mietstufeId");

-- CreateIndex
CREATE INDEX "Mieterhoehung_mietverhaeltnisId_datum_idx" ON "Mieterhoehung"("mietverhaeltnisId", "datum");

-- CreateIndex
CREATE INDEX "Mieterhoehung_dokumentId_idx" ON "Mieterhoehung"("dokumentId");

-- AddForeignKey
ALTER TABLE "Mietanpassung" ADD CONSTRAINT "Mietanpassung_mietverhaeltnisId_fkey" FOREIGN KEY ("mietverhaeltnisId") REFERENCES "Mietverhaeltnis"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mieterhoehung" ADD CONSTRAINT "Mieterhoehung_mietverhaeltnisId_fkey" FOREIGN KEY ("mietverhaeltnisId") REFERENCES "Mietverhaeltnis"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mieterhoehung" ADD CONSTRAINT "Mieterhoehung_dokumentId_fkey" FOREIGN KEY ("dokumentId") REFERENCES "Dokument"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mieterhoehung" ADD CONSTRAINT "Mieterhoehung_mietstufeId_fkey" FOREIGN KEY ("mietstufeId") REFERENCES "Mietstufe"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CHECK (nicht im Prisma-Schema)
ALTER TABLE "Mietanpassung" ADD CONSTRAINT "Mietanpassung_index_vollstaendig" CHECK (("indexMonat" IS NULL) = ("indexWertZehntel" IS NULL) AND ("indexMonat" IS NULL) = ("indexBasisjahr" IS NULL));
ALTER TABLE "Mietanpassung" ADD CONSTRAINT "Mietanpassung_index_gueltig" CHECK ("indexMonat" IS NULL OR ("indexWertZehntel" > 0 AND EXTRACT(DAY FROM "indexMonat") = 1));
ALTER TABLE "Mieterhoehung" ADD CONSTRAINT "Mieterhoehung_betraege_positiv" CHECK ("bisherCent" > 0 AND "neuCent" > 0);
ALTER TABLE "Mieterhoehung" ADD CONSTRAINT "Mieterhoehung_versand_vollstaendig" CHECK (("versendetAm" IS NULL) = ("versandWeg" IS NULL));
ALTER TABLE "Mieterhoehung" ADD CONSTRAINT "Mieterhoehung_ergebnis_vollstaendig" CHECK (("ergebnis" IS NULL) = ("ergebnisAm" IS NULL));
ALTER TABLE "Mieterhoehung" ADD CONSTRAINT "Mieterhoehung_frist_nur_verlangen" CHECK (("art" = 'VERGLEICHSMIETE') = ("fristBis" IS NOT NULL));
