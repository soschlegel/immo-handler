-- Paket „schaeden“ (rein ergänzend): Schadensfälle mit Verlauf und Fotos, Verweise an Dokument, Buchung und Aufgabe.
-- Die von Prisma erzeugten DROP INDEX der Teil-Indizes an "Vertragsunterschrift" sind entfernt (sie stehen nicht im Schema).

-- CreateEnum
CREATE TYPE "SchadenStatus" AS ENUM ('GEMELDET', 'IN_PRUEFUNG', 'BEAUFTRAGT', 'TERMIN', 'ERLEDIGT', 'ABGELEHNT');

-- CreateEnum
CREATE TYPE "SchadenMelder" AS ENUM ('MIETERBEREICH', 'MIETER', 'VERMIETER', 'HAUSVERWALTUNG', 'DRITTE');

-- CreateEnum
CREATE TYPE "SchadenDringlichkeit" AS ENUM ('NORMAL', 'BALD', 'NOTFALL');

-- CreateEnum
CREATE TYPE "SchadenKategorie" AS ENUM ('WASSER', 'HEIZUNG', 'ELEKTRO', 'FENSTER_TUEREN', 'SCHIMMEL', 'GERAET', 'AUSSEN', 'SONSTIGES');

-- CreateEnum
CREATE TYPE "SchadenKostentraeger" AS ENUM ('OFFEN', 'VERMIETER', 'MIETER', 'VERSICHERUNG', 'WEG', 'GETEILT');

-- CreateEnum
CREATE TYPE "VersicherungsfallStatus" AS ENUM ('GEMELDET', 'IN_BEARBEITUNG', 'REGULIERT', 'ABGELEHNT');

-- CreateEnum
CREATE TYPE "SchadenDokumentRolle" AS ENUM ('ANGEBOT', 'RECHNUNG', 'SCHREIBEN', 'SONSTIGES');

-- AlterTable
ALTER TABLE "Aufgabe" ADD COLUMN     "schadenId" TEXT;

-- AlterTable
ALTER TABLE "Buchung" ADD COLUMN     "schadenId" TEXT;

-- AlterTable
ALTER TABLE "Dokument" ADD COLUMN     "schadenId" TEXT,
ADD COLUMN     "schadenRolle" "SchadenDokumentRolle";

-- CreateTable
CREATE TABLE "Schaden" (
    "id" TEXT NOT NULL,
    "wohnobjektId" TEXT,
    "wohnungId" TEXT,
    "mietverhaeltnisId" TEXT,
    "titel" TEXT NOT NULL,
    "beschreibung" TEXT,
    "raum" TEXT,
    "gemeldetAm" DATE NOT NULL,
    "gemeldetVon" "SchadenMelder" NOT NULL DEFAULT 'VERMIETER',
    "dringlichkeit" "SchadenDringlichkeit" NOT NULL DEFAULT 'NORMAL',
    "kategorie" "SchadenKategorie" NOT NULL DEFAULT 'SONSTIGES',
    "status" "SchadenStatus" NOT NULL DEFAULT 'GEMELDET',
    "abgeschlossenAm" DATE,
    "bewegtAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "kontaktId" TEXT,
    "beauftragtAm" DATE,
    "terminAm" DATE,
    "terminVon" TEXT,
    "terminBis" TEXT,
    "kostenschaetzungCent" INTEGER,
    "kostentraeger" "SchadenKostentraeger" NOT NULL DEFAULT 'OFFEN',
    "kostentraegerNotiz" TEXT,
    "forderungCent" INTEGER,
    "forderungNotiz" TEXT,
    "versicherungStatus" "VersicherungsfallStatus",
    "versicherungVertragId" TEXT,
    "versicherungName" TEXT,
    "schadennummer" TEXT,
    "versicherungGemeldetAm" DATE,
    "erstattungErwartetCent" INTEGER,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Schaden_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SchadenVerlauf" (
    "id" TEXT NOT NULL,
    "schadenId" TEXT NOT NULL,
    "vonStatus" "SchadenStatus",
    "nachStatus" "SchadenStatus",
    "notiz" TEXT,
    "mitteilung" TEXT,
    "ergaenzung" TEXT,
    "fotos" INTEGER NOT NULL DEFAULT 0,
    "nutzerId" TEXT,
    "ueberKey" BOOLEAN NOT NULL DEFAULT false,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SchadenVerlauf_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SchadenFoto" (
    "id" TEXT NOT NULL,
    "schadenId" TEXT NOT NULL,
    "vomMieter" BOOLEAN NOT NULL DEFAULT false,
    "dateiname" TEXT NOT NULL,
    "mimeTyp" TEXT NOT NULL,
    "groesse" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "reihenfolge" INTEGER NOT NULL,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SchadenFoto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Schaden_status_dringlichkeit_idx" ON "Schaden"("status", "dringlichkeit");

-- CreateIndex
CREATE INDEX "Schaden_wohnobjektId_idx" ON "Schaden"("wohnobjektId");

-- CreateIndex
CREATE INDEX "Schaden_wohnungId_idx" ON "Schaden"("wohnungId");

-- CreateIndex
CREATE INDEX "Schaden_mietverhaeltnisId_erstelltAm_idx" ON "Schaden"("mietverhaeltnisId", "erstelltAm");

-- CreateIndex
CREATE INDEX "Schaden_kontaktId_idx" ON "Schaden"("kontaktId");

-- CreateIndex
CREATE INDEX "Schaden_versicherungVertragId_idx" ON "Schaden"("versicherungVertragId");

-- CreateIndex
CREATE INDEX "SchadenVerlauf_schadenId_erstelltAm_idx" ON "SchadenVerlauf"("schadenId", "erstelltAm");

-- CreateIndex
CREATE INDEX "SchadenVerlauf_nutzerId_idx" ON "SchadenVerlauf"("nutzerId");

-- CreateIndex
CREATE INDEX "SchadenFoto_schadenId_reihenfolge_idx" ON "SchadenFoto"("schadenId", "reihenfolge");

-- CreateIndex
CREATE INDEX "SchadenFoto_sha256_idx" ON "SchadenFoto"("sha256");

-- CreateIndex
CREATE INDEX "Aufgabe_schadenId_idx" ON "Aufgabe"("schadenId");

-- CreateIndex
CREATE INDEX "Buchung_schadenId_idx" ON "Buchung"("schadenId");

-- CreateIndex
CREATE INDEX "Dokument_schadenId_idx" ON "Dokument"("schadenId");

-- AddForeignKey
ALTER TABLE "Dokument" ADD CONSTRAINT "Dokument_schadenId_fkey" FOREIGN KEY ("schadenId") REFERENCES "Schaden"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Buchung" ADD CONSTRAINT "Buchung_schadenId_fkey" FOREIGN KEY ("schadenId") REFERENCES "Schaden"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Aufgabe" ADD CONSTRAINT "Aufgabe_schadenId_fkey" FOREIGN KEY ("schadenId") REFERENCES "Schaden"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Schaden" ADD CONSTRAINT "Schaden_wohnobjektId_fkey" FOREIGN KEY ("wohnobjektId") REFERENCES "Wohnobjekt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Schaden" ADD CONSTRAINT "Schaden_wohnungId_fkey" FOREIGN KEY ("wohnungId") REFERENCES "Wohnung"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Schaden" ADD CONSTRAINT "Schaden_mietverhaeltnisId_fkey" FOREIGN KEY ("mietverhaeltnisId") REFERENCES "Mietverhaeltnis"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Schaden" ADD CONSTRAINT "Schaden_kontaktId_fkey" FOREIGN KEY ("kontaktId") REFERENCES "Kontakt"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Schaden" ADD CONSTRAINT "Schaden_versicherungVertragId_fkey" FOREIGN KEY ("versicherungVertragId") REFERENCES "Vertrag"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchadenVerlauf" ADD CONSTRAINT "SchadenVerlauf_schadenId_fkey" FOREIGN KEY ("schadenId") REFERENCES "Schaden"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchadenVerlauf" ADD CONSTRAINT "SchadenVerlauf_nutzerId_fkey" FOREIGN KEY ("nutzerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchadenFoto" ADD CONSTRAINT "SchadenFoto_schadenId_fkey" FOREIGN KEY ("schadenId") REFERENCES "Schaden"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Genau ein Ort; ein Mietverhältnis nur an einer Einheit; Meldungen aus dem Mieterbereich gehören immer zu einem Mietverhältnis.
ALTER TABLE "Schaden" ADD CONSTRAINT "Schaden_ort_check" CHECK (num_nonnulls("wohnobjektId", "wohnungId") = 1);
ALTER TABLE "Schaden" ADD CONSTRAINT "Schaden_mietverhaeltnis_check" CHECK ("mietverhaeltnisId" IS NULL OR "wohnungId" IS NOT NULL);
ALTER TABLE "Schaden" ADD CONSTRAINT "Schaden_mieterbereich_check" CHECK ("gemeldetVon" <> 'MIETERBEREICH' OR "mietverhaeltnisId" IS NOT NULL);

-- Beträge in Cent, nie negativ
ALTER TABLE "Schaden" ADD CONSTRAINT "Schaden_betraege_check" CHECK (COALESCE("kostenschaetzungCent", 0) >= 0 AND COALESCE("forderungCent", 0) >= 0 AND COALESCE("erstattungErwartetCent", 0) >= 0);

-- Abgeschlossen genau dann, wenn erledigt oder abgelehnt
ALTER TABLE "Schaden" ADD CONSTRAINT "Schaden_abgeschlossen_check" CHECK ((status IN ('ERLEDIGT', 'ABGELEHNT')) = ("abgeschlossenAm" IS NOT NULL));
