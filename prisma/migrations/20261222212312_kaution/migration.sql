-- CreateEnum
CREATE TYPE "KautionAnlage" AS ENUM ('KAUTIONSKONTO', 'BUERGSCHAFT', 'SONSTIGE');

-- CreateEnum
CREATE TYPE "KautionsbewegungArt" AS ENUM ('EINZAHLUNG', 'ZINSEN', 'EINBEHALT', 'RUECKZAHLUNG');

-- CreateEnum
CREATE TYPE "EinbehaltGrund" AS ENUM ('MIETE', 'NEBENKOSTEN', 'SCHADEN', 'NK_AUSSTEHEND', 'SONSTIGES');

-- CreateEnum
CREATE TYPE "MahnArt" AS ENUM ('ERINNERUNG', 'MAHNUNG');

-- CreateEnum
CREATE TYPE "VersandWeg" AS ENUM ('POST', 'EMAIL', 'PERSOENLICH');

-- AlterTable
ALTER TABLE "Zaehlerstand" ADD COLUMN     "dokumentId" TEXT;

-- CreateTable
CREATE TABLE "Kaution" (
    "id" TEXT NOT NULL,
    "mietverhaeltnisId" TEXT NOT NULL,
    "anlage" "KautionAnlage" NOT NULL DEFAULT 'KAUTIONSKONTO',
    "bank" TEXT,
    "konto" TEXT,
    "notiz" TEXT,
    "abgerechnetAm" DATE,
    "abrechnungDokumentId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Kaution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Kautionsbewegung" (
    "id" TEXT NOT NULL,
    "mietverhaeltnisId" TEXT NOT NULL,
    "datum" DATE NOT NULL,
    "art" "KautionsbewegungArt" NOT NULL,
    "betragCent" INTEGER NOT NULL,
    "grund" "EinbehaltGrund",
    "text" TEXT,
    "buchungId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Kautionsbewegung_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Mahnschreiben" (
    "id" TEXT NOT NULL,
    "mietverhaeltnisId" TEXT NOT NULL,
    "art" "MahnArt" NOT NULL,
    "datum" DATE NOT NULL,
    "fristBis" DATE NOT NULL,
    "rueckstandCent" INTEGER NOT NULL,
    "posten" JSONB NOT NULL DEFAULT '[]',
    "dokumentId" TEXT,
    "versendetAm" DATE,
    "versandWeg" "VersandWeg",
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Mahnschreiben_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Kaution_mietverhaeltnisId_key" ON "Kaution"("mietverhaeltnisId");

-- CreateIndex
CREATE INDEX "Kaution_abrechnungDokumentId_idx" ON "Kaution"("abrechnungDokumentId");

-- CreateIndex
CREATE INDEX "Kautionsbewegung_mietverhaeltnisId_datum_idx" ON "Kautionsbewegung"("mietverhaeltnisId", "datum");

-- CreateIndex
CREATE INDEX "Kautionsbewegung_buchungId_idx" ON "Kautionsbewegung"("buchungId");

-- CreateIndex
CREATE INDEX "Mahnschreiben_mietverhaeltnisId_datum_idx" ON "Mahnschreiben"("mietverhaeltnisId", "datum");

-- CreateIndex
CREATE INDEX "Mahnschreiben_dokumentId_idx" ON "Mahnschreiben"("dokumentId");

-- CreateIndex
CREATE INDEX "Zaehlerstand_dokumentId_idx" ON "Zaehlerstand"("dokumentId");

-- AddForeignKey
ALTER TABLE "Zaehlerstand" ADD CONSTRAINT "Zaehlerstand_dokumentId_fkey" FOREIGN KEY ("dokumentId") REFERENCES "Dokument"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Kaution" ADD CONSTRAINT "Kaution_mietverhaeltnisId_fkey" FOREIGN KEY ("mietverhaeltnisId") REFERENCES "Mietverhaeltnis"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Kaution" ADD CONSTRAINT "Kaution_abrechnungDokumentId_fkey" FOREIGN KEY ("abrechnungDokumentId") REFERENCES "Dokument"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Kautionsbewegung" ADD CONSTRAINT "Kautionsbewegung_mietverhaeltnisId_fkey" FOREIGN KEY ("mietverhaeltnisId") REFERENCES "Mietverhaeltnis"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Kautionsbewegung" ADD CONSTRAINT "Kautionsbewegung_buchungId_fkey" FOREIGN KEY ("buchungId") REFERENCES "Buchung"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mahnschreiben" ADD CONSTRAINT "Mahnschreiben_mietverhaeltnisId_fkey" FOREIGN KEY ("mietverhaeltnisId") REFERENCES "Mietverhaeltnis"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mahnschreiben" ADD CONSTRAINT "Mahnschreiben_dokumentId_fkey" FOREIGN KEY ("dokumentId") REFERENCES "Dokument"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Paket „kaution“: Bedingungen, die nicht im Prisma-Schema stehen
ALTER TABLE "Kautionsbewegung" ADD CONSTRAINT "Kautionsbewegung_betrag_positiv" CHECK ("betragCent" > 0);
ALTER TABLE "Kautionsbewegung" ADD CONSTRAINT "Kautionsbewegung_grund_nur_einbehalt" CHECK (("art" = 'EINBEHALT') = ("grund" IS NOT NULL));
ALTER TABLE "Mahnschreiben" ADD CONSTRAINT "Mahnschreiben_rueckstand_positiv" CHECK ("rueckstandCent" > 0);
ALTER TABLE "Mahnschreiben" ADD CONSTRAINT "Mahnschreiben_versand_vollstaendig" CHECK (("versendetAm" IS NULL) = ("versandWeg" IS NULL));
