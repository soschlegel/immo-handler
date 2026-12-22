-- AlterTable
ALTER TABLE "Wohnung" ADD COLUMN     "ohneAbschreibung" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "ohneAbschreibungGrund" TEXT;
