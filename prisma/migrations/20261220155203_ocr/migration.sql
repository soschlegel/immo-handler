-- CreateEnum
CREATE TYPE "TextQuelle" AS ENUM ('AUSZUG', 'TEXTERKENNUNG');

-- CreateEnum
CREATE TYPE "TexterkennungStatus" AS ENUM ('KEINE', 'AUSSTEHEND', 'LAEUFT', 'FERTIG', 'FEHLER', 'NICHT_VERFUEGBAR');

-- AlterTable
ALTER TABLE "Dokument" ADD COLUMN     "ocrAm" TIMESTAMP(3),
ADD COLUMN     "ocrFehler" TEXT,
ADD COLUMN     "ocrSeiten" INTEGER,
ADD COLUMN     "ocrSeitenGesamt" INTEGER,
ADD COLUMN     "ocrStatus" "TexterkennungStatus" NOT NULL DEFAULT 'KEINE',
ADD COLUMN     "textQuelle" "TextQuelle";

-- CreateIndex
CREATE INDEX "Dokument_ocrStatus_idx" ON "Dokument"("ocrStatus");

-- Paket „ocr“ (von Hand ergänzt): Vorhandener Text stammt aus dem bisherigen Auszug (Textebene bzw. Klartext).
UPDATE "Dokument" SET "textQuelle" = 'AUSZUG' WHERE "text" IS NOT NULL;

-- Eine Herkunft gibt es nur mit Text; Seitenzahlen nie negativ, verarbeitete höchstens so viele wie vorhanden.
ALTER TABLE "Dokument" ADD CONSTRAINT "Dokument_textquelle_mit_text" CHECK ("textQuelle" IS NULL OR "text" IS NOT NULL);
ALTER TABLE "Dokument" ADD CONSTRAINT "Dokument_ocr_seiten" CHECK (
  ("ocrSeiten" IS NULL OR "ocrSeiten" >= 0)
  AND ("ocrSeitenGesamt" IS NULL OR "ocrSeitenGesamt" >= 0)
  AND ("ocrSeiten" IS NULL OR "ocrSeitenGesamt" IS NULL OR "ocrSeiten" <= "ocrSeitenGesamt")
);
