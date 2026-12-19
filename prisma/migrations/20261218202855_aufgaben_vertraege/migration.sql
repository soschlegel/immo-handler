-- Paket „Aufgaben und Verträge“: rein ergänzend (neue Tabellen und Enums, eine neue leere Spalte an
-- "Abrechnungsposten"; vorhandene Daten bleiben unverändert).

-- CreateEnum
CREATE TYPE "AufgabenStatus" AS ENUM ('OFFEN', 'IN_ARBEIT', 'WARTET', 'ERLEDIGT');

-- CreateEnum
CREATE TYPE "AufgabenPrioritaet" AS ENUM ('NIEDRIG', 'MITTEL', 'HOCH', 'DRINGEND');

-- CreateEnum
CREATE TYPE "VertragsKategorie" AS ENUM ('VERSICHERUNG', 'VERWALTUNG', 'VERSORGUNG', 'WARTUNG', 'TELEKOMMUNIKATION', 'SONSTIGE');

-- AlterTable
ALTER TABLE "Abrechnungsposten" ADD COLUMN     "grundsteuerId" TEXT;

-- CreateTable
CREATE TABLE "Aufgabe" (
    "id" TEXT NOT NULL,
    "wohnobjektId" TEXT,
    "wohnungId" TEXT,
    "mietverhaeltnisId" TEXT,
    "kontaktId" TEXT,
    "emailId" TEXT,
    "titel" TEXT NOT NULL,
    "beschreibung" TEXT,
    "status" "AufgabenStatus" NOT NULL DEFAULT 'OFFEN',
    "prioritaet" "AufgabenPrioritaet" NOT NULL DEFAULT 'MITTEL',
    "kategorie" TEXT,
    "faelligAm" DATE,
    "erledigtAm" DATE,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Aufgabe_pkey" PRIMARY KEY ("id"),
    -- Genau ein Ort: Wohnobjekt oder Wohnung (prüft zusätzlich der Dienst).
    CONSTRAINT "Aufgabe_genau_ein_ort" CHECK (num_nonnulls("wohnobjektId", "wohnungId") = 1),
    -- Ein Mietverhältnis nur bei Aufgaben an einer Wohnung (dass es zu dieser Wohnung gehört, prüft der Dienst).
    CONSTRAINT "Aufgabe_mietverhaeltnis_nur_an_wohnung" CHECK ("mietverhaeltnisId" IS NULL OR "wohnungId" IS NOT NULL)
);

-- CreateTable
CREATE TABLE "Vertrag" (
    "id" TEXT NOT NULL,
    "wohnobjektId" TEXT,
    "wohnungId" TEXT,
    "kategorie" "VertragsKategorie" NOT NULL,
    "name" TEXT NOT NULL,
    "anbieter" TEXT,
    "vertragsnummer" TEXT,
    "beginn" DATE,
    "ende" DATE,
    "kuendigungsfristMonate" INTEGER,
    "verlaengerungMonate" INTEGER,
    "jahreskostenCent" INTEGER,
    "umlagefaehig" BOOLEAN NOT NULL DEFAULT false,
    "notiz" TEXT,
    "dokumentId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Vertrag_pkey" PRIMARY KEY ("id"),
    -- Höchstens ein Ort; ohne Ort gilt der Vertrag übergreifend (z. B. Rechtsschutz).
    CONSTRAINT "Vertrag_hoechstens_ein_ort" CHECK (num_nonnulls("wohnobjektId", "wohnungId") <= 1),
    CONSTRAINT "Vertrag_kosten_nicht_negativ" CHECK ("jahreskostenCent" IS NULL OR "jahreskostenCent" >= 0),
    CONSTRAINT "Vertrag_frist_nicht_negativ" CHECK ("kuendigungsfristMonate" IS NULL OR "kuendigungsfristMonate" >= 0),
    CONSTRAINT "Vertrag_verlaengerung_positiv" CHECK ("verlaengerungMonate" IS NULL OR "verlaengerungMonate" > 0)
);

-- CreateIndex
CREATE INDEX "Aufgabe_status_faelligAm_idx" ON "Aufgabe"("status", "faelligAm");

-- CreateIndex
CREATE INDEX "Aufgabe_wohnobjektId_idx" ON "Aufgabe"("wohnobjektId");

-- CreateIndex
CREATE INDEX "Aufgabe_wohnungId_idx" ON "Aufgabe"("wohnungId");

-- CreateIndex
CREATE INDEX "Aufgabe_mietverhaeltnisId_idx" ON "Aufgabe"("mietverhaeltnisId");

-- CreateIndex
CREATE INDEX "Aufgabe_kontaktId_idx" ON "Aufgabe"("kontaktId");

-- CreateIndex
CREATE INDEX "Aufgabe_emailId_idx" ON "Aufgabe"("emailId");

-- CreateIndex
CREATE INDEX "Vertrag_kategorie_idx" ON "Vertrag"("kategorie");

-- CreateIndex
CREATE INDEX "Vertrag_wohnobjektId_idx" ON "Vertrag"("wohnobjektId");

-- CreateIndex
CREATE INDEX "Vertrag_wohnungId_idx" ON "Vertrag"("wohnungId");

-- CreateIndex
CREATE INDEX "Vertrag_ende_idx" ON "Vertrag"("ende");

-- CreateIndex
CREATE INDEX "Vertrag_dokumentId_idx" ON "Vertrag"("dokumentId");

-- CreateIndex
CREATE INDEX "Abrechnungsposten_grundsteuerId_idx" ON "Abrechnungsposten"("grundsteuerId");

-- AddForeignKey
ALTER TABLE "Abrechnungsposten" ADD CONSTRAINT "Abrechnungsposten_grundsteuerId_fkey" FOREIGN KEY ("grundsteuerId") REFERENCES "Grundsteuer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Aufgabe" ADD CONSTRAINT "Aufgabe_wohnobjektId_fkey" FOREIGN KEY ("wohnobjektId") REFERENCES "Wohnobjekt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Aufgabe" ADD CONSTRAINT "Aufgabe_wohnungId_fkey" FOREIGN KEY ("wohnungId") REFERENCES "Wohnung"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Aufgabe" ADD CONSTRAINT "Aufgabe_mietverhaeltnisId_fkey" FOREIGN KEY ("mietverhaeltnisId") REFERENCES "Mietverhaeltnis"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Aufgabe" ADD CONSTRAINT "Aufgabe_kontaktId_fkey" FOREIGN KEY ("kontaktId") REFERENCES "Kontakt"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Aufgabe" ADD CONSTRAINT "Aufgabe_emailId_fkey" FOREIGN KEY ("emailId") REFERENCES "Email"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vertrag" ADD CONSTRAINT "Vertrag_wohnobjektId_fkey" FOREIGN KEY ("wohnobjektId") REFERENCES "Wohnobjekt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vertrag" ADD CONSTRAINT "Vertrag_wohnungId_fkey" FOREIGN KEY ("wohnungId") REFERENCES "Wohnung"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vertrag" ADD CONSTRAINT "Vertrag_dokumentId_fkey" FOREIGN KEY ("dokumentId") REFERENCES "Dokument"("id") ON DELETE SET NULL ON UPDATE CASCADE;
