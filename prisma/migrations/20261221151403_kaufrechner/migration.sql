-- CreateEnum
CREATE TYPE "ObjektStatus" AS ENUM ('BESTAND', 'ZU_PRUEFEN', 'KAUFINTERESSE', 'BESICHTIGT', 'ANGEBOT', 'VERWORFEN');

-- CreateEnum
CREATE TYPE "SzenarioNutzung" AS ENUM ('VERMIETUNG', 'EIGENNUTZUNG');

-- AlterTable
ALTER TABLE "Wohnobjekt" ADD COLUMN     "angebotspreisCent" INTEGER,
ADD COLUMN     "anzeigeUrl" TEXT,
ADD COLUMN     "bundesland" TEXT,
ADD COLUMN     "status" "ObjektStatus" NOT NULL DEFAULT 'BESTAND';

-- CreateTable
CREATE TABLE "Szenario" (
    "id" TEXT NOT NULL,
    "wohnobjektId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nutzung" "SzenarioNutzung" NOT NULL DEFAULT 'VERMIETUNG',
    "hauptszenario" BOOLEAN NOT NULL DEFAULT false,
    "eingaben" JSONB NOT NULL,
    "uebernommenAm" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Szenario_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Szenario_wohnobjektId_idx" ON "Szenario"("wohnobjektId");

-- AddForeignKey
ALTER TABLE "Szenario" ADD CONSTRAINT "Szenario_wohnobjektId_fkey" FOREIGN KEY ("wohnobjektId") REFERENCES "Wohnobjekt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Höchstens ein Hauptszenario je Wohnobjekt
CREATE UNIQUE INDEX "Szenario_hauptszenario_key" ON "Szenario"("wohnobjektId") WHERE "hauptszenario";

-- Bundesland als Kürzel, Angebotspreis nicht negativ, Anzeige-Link nur https
ALTER TABLE "Wohnobjekt" ADD CONSTRAINT "Wohnobjekt_bundesland" CHECK ("bundesland" IS NULL OR "bundesland" IN ('BW','BY','BE','BB','HB','HH','HE','MV','NI','NW','RP','SL','SN','ST','SH','TH'));
ALTER TABLE "Wohnobjekt" ADD CONSTRAINT "Wohnobjekt_angebotspreis" CHECK ("angebotspreisCent" IS NULL OR "angebotspreisCent" >= 0);
ALTER TABLE "Wohnobjekt" ADD CONSTRAINT "Wohnobjekt_anzeige_url" CHECK ("anzeigeUrl" IS NULL OR "anzeigeUrl" LIKE 'https://%');

-- Status für die Filter „Bestand | Kandidaten | Verworfen“
CREATE INDEX "Wohnobjekt_status_idx" ON "Wohnobjekt"("status");
