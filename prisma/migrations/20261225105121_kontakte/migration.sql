-- Paket „kontakte“: Kontakte ohne festen Ort und an mehreren Wohnobjekten, Gewerke, „bevorzugt“.
-- Ergänzend (neuer Enum, neue Tabelle, zwei neue Spalten), dazu zwei bewusste Schritte:
-- 1. Der CHECK „genau ein Ort“ wird gelockert (Begründung unten).
-- 2. Die bisherigen Zuordnungen werden in die neue Tabelle kopiert; „wohnobjektId“ und „fuerMieter“ am Kontakt bleiben stehen.

-- CreateEnum
CREATE TYPE "Gewerk" AS ENUM ('SANITAER_HEIZUNG', 'ELEKTRO', 'MALER', 'SCHREINER_FENSTER', 'DACH', 'SCHLUESSELDIENST', 'GARTEN_WINTERDIENST', 'REINIGUNG', 'SCHORNSTEINFEGER', 'HAUSGERAETE', 'SONSTIGES');

-- AlterTable
ALTER TABLE "Kontakt" ADD COLUMN     "bevorzugt" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "gewerke" "Gewerk"[];

-- CreateTable
CREATE TABLE "KontaktObjekt" (
    "kontaktId" TEXT NOT NULL,
    "wohnobjektId" TEXT NOT NULL,
    "fuerMieter" BOOLEAN NOT NULL DEFAULT false,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KontaktObjekt_pkey" PRIMARY KEY ("kontaktId","wohnobjektId")
);

-- CreateIndex
CREATE INDEX "KontaktObjekt_wohnobjektId_idx" ON "KontaktObjekt"("wohnobjektId");

-- AddForeignKey
ALTER TABLE "KontaktObjekt" ADD CONSTRAINT "KontaktObjekt_kontaktId_fkey" FOREIGN KEY ("kontaktId") REFERENCES "Kontakt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "KontaktObjekt" ADD CONSTRAINT "KontaktObjekt_wohnobjektId_fkey" FOREIGN KEY ("wohnobjektId") REFERENCES "Wohnobjekt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Ort eines Kontakts: bisher genau einer (Wohnobjekt oder Mietverhältnis). Künftig Mietverhältnis ODER beliebig viele
-- Wohnobjekte, auch keines (allgemeiner Kontakt). Die alte Spalte darf deshalb leer sein, auch ohne Mietverhältnis; beides
-- zugleich bleibt verboten. Jede vorhandene Zeile und alles, was die Fassung davor schreibt, erfüllt auch die neue Bedingung.
-- Dass ein Kontakt am Mietverhältnis keine Zeile in "KontaktObjekt" hat, lässt sich über zwei Tabellen nicht als CHECK
-- ausdrücken; das prüft der Dienst (src/server/dienste/kontakt-zuordnung.ts).
ALTER TABLE "Kontakt" DROP CONSTRAINT "Kontakt_genau_ein_ort";
ALTER TABLE "Kontakt" ADD CONSTRAINT "Kontakt_hoechstens_ein_ort" CHECK (num_nonnulls("wohnobjektId", "mietverhaeltnisId") <= 1);

-- Bisherige Zuordnungen übernehmen, die Freigabe für Mieter geht mit. Kontakte an Mietverhältnissen bleiben, wie sie sind.
INSERT INTO "KontaktObjekt" ("kontaktId", "wohnobjektId", "fuerMieter", "erstelltAm")
SELECT "id", "wohnobjektId", "fuerMieter", "erstelltAm" FROM "Kontakt" WHERE "wohnobjektId" IS NOT NULL
ON CONFLICT DO NOTHING;
