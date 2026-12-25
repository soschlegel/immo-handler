-- AlterTable
ALTER TABLE "InteressentLink" ADD COLUMN     "pinFassung" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "pinFehlversuche" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "pinGesperrtAm" TIMESTAMP(3),
ADD COLUMN     "pinHash" TEXT,
ADD COLUMN     "zuletztGeoeffnetAm" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Mieter" ADD COLUMN     "bisherigeAnschrift" TEXT,
ADD COLUMN     "geburtsdatum" DATE;

-- AlterTable
ALTER TABLE "Dokument" ADD COLUMN     "geschuetzt" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "loeschenAb" DATE;

-- Selbstauskunft und Nachweise: Die Datenbank selbst verhindert Freigabe, ausgelesenen Text und KI-Ergebnisse.
ALTER TABLE "Dokument" ADD CONSTRAINT "Dokument_geschuetzt_check" CHECK (
  NOT "geschuetzt" OR (NOT "fuerMieter" AND "text" IS NULL AND "textQuelle" IS NULL AND "ocrStatus" = 'KEINE'
    AND "kiStatus" = 'KEINE' AND "kiErgebnis" IS NULL AND "kiZusammenfassung" IS NULL)
);

-- Eine PIN gibt es nur für persönliche Links.
ALTER TABLE "InteressentLink" ADD CONSTRAINT "InteressentLink_pin_check" CHECK ("pinHash" IS NULL OR "interessentId" IS NOT NULL);
