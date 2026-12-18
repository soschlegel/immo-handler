-- Paket „Finanzen“: rein ergänzend (neue Tabellen und Enums, vorhandene Tabellen bleiben unverändert).

-- CreateEnum
CREATE TYPE "BuchungsArt" AS ENUM ('EINNAHME', 'AUSGABE');

-- CreateEnum
CREATE TYPE "BuchungsKategorie" AS ENUM ('MIETE', 'NEBENKOSTEN_VORAUSZAHLUNG', 'NEBENKOSTEN_ABRECHNUNG', 'HAUSGELD', 'INSTANDHALTUNG', 'DARLEHENSZINSEN', 'TILGUNG', 'GRUNDSTEUER', 'VERSICHERUNG', 'VERWALTUNG', 'FAHRTKOSTEN', 'SONSTIGE');

-- CreateTable
CREATE TABLE "Darlehen" (
    "id" TEXT NOT NULL,
    "wohnobjektId" TEXT,
    "wohnungId" TEXT,
    "bank" TEXT NOT NULL,
    "darlehensnummer" TEXT,
    "betragCent" INTEGER NOT NULL,
    "zinssatzProzent" DECIMAL(5,3),
    "zinsbindungBis" DATE,
    "rateCent" INTEGER,
    "beginn" DATE,
    "ende" DATE,
    "restschuldCent" INTEGER,
    "restschuldStand" DATE,
    "notiz" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Darlehen_pkey" PRIMARY KEY ("id"),
    -- Genau ein Ort: Wohnobjekt oder Wohnung (prüft zusätzlich der Dienst).
    CONSTRAINT "Darlehen_genau_ein_ort" CHECK (num_nonnulls("wohnobjektId", "wohnungId") = 1),
    CONSTRAINT "Darlehen_betrag_positiv" CHECK ("betragCent" > 0)
);

-- CreateTable
CREATE TABLE "Grundsteuer" (
    "id" TEXT NOT NULL,
    "wohnungId" TEXT NOT NULL,
    "jahr" INTEGER NOT NULL,
    "betragCent" INTEGER NOT NULL,
    "aktenzeichen" TEXT,
    "notiz" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Grundsteuer_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Grundsteuer_betrag_positiv" CHECK ("betragCent" > 0)
);

-- CreateTable
CREATE TABLE "Buchung" (
    "id" TEXT NOT NULL,
    "wohnobjektId" TEXT,
    "wohnungId" TEXT,
    "mietverhaeltnisId" TEXT,
    "art" "BuchungsArt" NOT NULL,
    "kategorie" "BuchungsKategorie" NOT NULL,
    "betragCent" INTEGER NOT NULL,
    "datum" DATE NOT NULL,
    "beschreibung" TEXT,
    "steuerrelevant" BOOLEAN NOT NULL,
    "dokumentId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Buchung_pkey" PRIMARY KEY ("id"),
    -- Genau ein Ort: Wohnobjekt oder Wohnung (prüft zusätzlich der Dienst).
    CONSTRAINT "Buchung_genau_ein_ort" CHECK (num_nonnulls("wohnobjektId", "wohnungId") = 1),
    -- Ein Mietverhältnis nur bei Buchungen an einer Wohnung (dass es zu dieser Wohnung gehört, prüft der Dienst).
    CONSTRAINT "Buchung_mietverhaeltnis_nur_an_wohnung" CHECK ("mietverhaeltnisId" IS NULL OR "wohnungId" IS NOT NULL),
    -- Beträge immer positiv; die Richtung steht in "art".
    CONSTRAINT "Buchung_betrag_positiv" CHECK ("betragCent" > 0)
);

-- CreateIndex
CREATE INDEX "Darlehen_wohnobjektId_idx" ON "Darlehen"("wohnobjektId");

-- CreateIndex
CREATE INDEX "Darlehen_wohnungId_idx" ON "Darlehen"("wohnungId");

-- CreateIndex
CREATE INDEX "Darlehen_zinsbindungBis_idx" ON "Darlehen"("zinsbindungBis");

-- CreateIndex
CREATE INDEX "Grundsteuer_jahr_idx" ON "Grundsteuer"("jahr");

-- CreateIndex
CREATE UNIQUE INDEX "Grundsteuer_wohnungId_jahr_key" ON "Grundsteuer"("wohnungId", "jahr");

-- CreateIndex
CREATE INDEX "Buchung_datum_idx" ON "Buchung"("datum");

-- CreateIndex
CREATE INDEX "Buchung_wohnobjektId_datum_idx" ON "Buchung"("wohnobjektId", "datum");

-- CreateIndex
CREATE INDEX "Buchung_wohnungId_datum_idx" ON "Buchung"("wohnungId", "datum");

-- CreateIndex
CREATE INDEX "Buchung_mietverhaeltnisId_idx" ON "Buchung"("mietverhaeltnisId");

-- CreateIndex
CREATE INDEX "Buchung_dokumentId_idx" ON "Buchung"("dokumentId");

-- CreateIndex
CREATE INDEX "Buchung_kategorie_idx" ON "Buchung"("kategorie");

-- AddForeignKey
ALTER TABLE "Darlehen" ADD CONSTRAINT "Darlehen_wohnobjektId_fkey" FOREIGN KEY ("wohnobjektId") REFERENCES "Wohnobjekt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Darlehen" ADD CONSTRAINT "Darlehen_wohnungId_fkey" FOREIGN KEY ("wohnungId") REFERENCES "Wohnung"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Grundsteuer" ADD CONSTRAINT "Grundsteuer_wohnungId_fkey" FOREIGN KEY ("wohnungId") REFERENCES "Wohnung"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Buchung" ADD CONSTRAINT "Buchung_wohnobjektId_fkey" FOREIGN KEY ("wohnobjektId") REFERENCES "Wohnobjekt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Buchung" ADD CONSTRAINT "Buchung_wohnungId_fkey" FOREIGN KEY ("wohnungId") REFERENCES "Wohnung"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Buchung" ADD CONSTRAINT "Buchung_mietverhaeltnisId_fkey" FOREIGN KEY ("mietverhaeltnisId") REFERENCES "Mietverhaeltnis"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Buchung" ADD CONSTRAINT "Buchung_dokumentId_fkey" FOREIGN KEY ("dokumentId") REFERENCES "Dokument"("id") ON DELETE SET NULL ON UPDATE CASCADE;
