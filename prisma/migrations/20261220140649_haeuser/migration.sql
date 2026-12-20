-- CreateEnum
CREATE TYPE "EinheitArt" AS ENUM ('WOHNUNG', 'HAUS', 'STELLPLATZ');

-- CreateEnum
CREATE TYPE "Steuerermaessigung" AS ENUM ('HAUSHALTSNAHE_DIENSTLEISTUNG', 'HANDWERKERLEISTUNG');

-- AlterTable
ALTER TABLE "Abrechnungsposten" ADD COLUMN     "lohnanteilCent" INTEGER,
ADD COLUMN     "steuerermaessigung" "Steuerermaessigung";

-- AlterTable
ALTER TABLE "Wohnobjekt" ADD COLUMN     "weg" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "Wohnung" ADD COLUMN     "art" "EinheitArt" NOT NULL DEFAULT 'WOHNUNG',
ADD COLUMN     "grundstuecksflaecheQm" DECIMAL(10,2);

-- CreateTable
CREATE TABLE "Selbstnutzung" (
    "id" TEXT NOT NULL,
    "wohnungId" TEXT NOT NULL,
    "beginn" DATE NOT NULL,
    "ende" DATE,
    "notiz" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Selbstnutzung_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Selbstnutzung_wohnungId_beginn_idx" ON "Selbstnutzung"("wohnungId", "beginn");

-- AddForeignKey
ALTER TABLE "Selbstnutzung" ADD CONSTRAINT "Selbstnutzung_wohnungId_fkey" FOREIGN KEY ("wohnungId") REFERENCES "Wohnung"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Ende nicht vor Beginn (wie bei Mietverhältnissen; Überschneidungen prüft der Dienst)
ALTER TABLE "Selbstnutzung" ADD CONSTRAINT "Selbstnutzung_ende_nach_beginn" CHECK ("ende" IS NULL OR "ende" >= "beginn");

-- Lohnanteil nur mit Kennzeichen nach § 35a EStG und nicht negativ
ALTER TABLE "Abrechnungsposten" ADD CONSTRAINT "Abrechnungsposten_lohnanteil" CHECK ("lohnanteilCent" IS NULL OR ("lohnanteilCent" >= 0 AND "steuerermaessigung" IS NOT NULL));
