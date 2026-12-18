-- Paket KI-Endpunkte: KI für die Dokument-Auswertung in den Einstellungen wählen (rein ergänzend).

-- CreateEnum
CREATE TYPE "KiEndpunktArt" AS ENUM ('ANTHROPIC', 'OPENAI_KOMPATIBEL');

-- AlterTable
ALTER TABLE "Dokument" ADD COLUMN     "kiAuswerter" TEXT,
ADD COLUMN     "kiFehler" TEXT;

-- CreateTable
CREATE TABLE "KiEndpunkt" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "art" "KiEndpunktArt" NOT NULL,
    "basisUrl" TEXT,
    "modell" TEXT NOT NULL,
    "apiKeyVerschluesselt" TEXT,
    "kannDateien" BOOLEAN NOT NULL DEFAULT false,
    "aktiv" BOOLEAN NOT NULL DEFAULT false,
    "letzterTestAm" TIMESTAMP(3),
    "letzterTestOk" BOOLEAN,
    "letzterTestMeldung" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KiEndpunkt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "KiEndpunkt_aktiv_key" ON "KiEndpunkt"("aktiv") WHERE (aktiv);

-- Adresse ist Pflicht für OpenAI-kompatible Endpunkte.
ALTER TABLE "KiEndpunkt" ADD CONSTRAINT "KiEndpunkt_basisUrl_check" CHECK ("art" <> 'OPENAI_KOMPATIBEL' OR "basisUrl" IS NOT NULL);

-- Vorhandene Fehlschläge: Meldung des letzten KI-Jobs ans Dokument übernehmen.
UPDATE "Dokument" d SET "kiFehler" = (
  SELECT j."fehler" FROM "Job" j
  WHERE j."typ" = 'ki-auswertung' AND j."nutzlast"->>'objekt' = d."id"
  ORDER BY j."erstelltAm" DESC LIMIT 1
)
WHERE d."kiStatus" = 'FEHLER';
