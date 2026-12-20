-- CreateEnum
CREATE TYPE "KiGrundlage" AS ENUM ('DATEI', 'TEXT', 'TEXTERKENNUNG');

-- AlterTable
ALTER TABLE "Dokument" ADD COLUMN     "kiGrundlage" "KiGrundlage";
