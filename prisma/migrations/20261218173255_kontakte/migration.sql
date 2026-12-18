-- Paket „Kontakte“: rein ergänzend (neue Tabelle und neuer Enum, vorhandene Tabellen bleiben unverändert).

-- CreateEnum
CREATE TYPE "KontaktRolle" AS ENUM ('WEG_VERWALTUNG', 'MIETVERWALTUNG', 'HAUSMEISTER', 'VERWALTUNGSBEIRAT', 'HANDWERKER', 'VERSORGER', 'BUERGE', 'BETREUER', 'ANGEHOERIGE', 'ANSPRECHPARTNER', 'SONSTIGE');

-- CreateTable
CREATE TABLE "Kontakt" (
    "id" TEXT NOT NULL,
    "rolle" "KontaktRolle" NOT NULL,
    "bezeichnung" TEXT,
    "name" TEXT NOT NULL,
    "firma" TEXT,
    "email" TEXT,
    "telefon" TEXT,
    "mobil" TEXT,
    "anschrift" TEXT,
    "notiz" TEXT,
    "wohnobjektId" TEXT,
    "mietverhaeltnisId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Kontakt_pkey" PRIMARY KEY ("id"),
    -- Genau ein Ort: Wohnobjekt oder Mietverhältnis (prüft zusätzlich der Dienst).
    CONSTRAINT "Kontakt_genau_ein_ort" CHECK (num_nonnulls("wohnobjektId", "mietverhaeltnisId") = 1)
);

-- CreateIndex
CREATE INDEX "Kontakt_wohnobjektId_idx" ON "Kontakt"("wohnobjektId");

-- CreateIndex
CREATE INDEX "Kontakt_mietverhaeltnisId_idx" ON "Kontakt"("mietverhaeltnisId");

-- CreateIndex
CREATE INDEX "Kontakt_email_idx" ON "Kontakt"("email");

-- AddForeignKey
ALTER TABLE "Kontakt" ADD CONSTRAINT "Kontakt_wohnobjektId_fkey" FOREIGN KEY ("wohnobjektId") REFERENCES "Wohnobjekt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Kontakt" ADD CONSTRAINT "Kontakt_mietverhaeltnisId_fkey" FOREIGN KEY ("mietverhaeltnisId") REFERENCES "Mietverhaeltnis"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
