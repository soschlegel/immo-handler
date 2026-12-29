-- Paket „ablage“: Uploads aus dem Mieter-Image, die noch in dessen Eingangs-Ordner liegen. Vorhandene Zeilen liegen in der Ablage (false).
-- AlterTable
ALTER TABLE "InteressentUnterlage" ADD COLUMN     "imEingang" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "SchadenFoto" ADD COLUMN     "imEingang" BOOLEAN NOT NULL DEFAULT false;
