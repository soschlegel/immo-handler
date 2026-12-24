-- Paket „kuendigung“ (rein ergänzend): Kündigung mit Fristen, Aufhebungsvertrag mit Unterschriften, Aufgaben zum Auszug.
-- Die von Prisma erzeugten DROP INDEX der Teil-Indizes an "Vertragsunterschrift" sind entfernt (sie stehen nicht im Schema).

-- CreateEnum
CREATE TYPE "KuendigungVon" AS ENUM ('MIETER', 'VERMIETER');

-- CreateEnum
CREATE TYPE "KuendigungArt" AS ENUM ('ORDENTLICH', 'AUSSERORDENTLICH', 'SONDERKUENDIGUNG');

-- CreateEnum
CREATE TYPE "KuendigungForm" AS ENUM ('SCHRIFT', 'E_MAIL', 'MUENDLICH', 'ANDERE');

-- CreateEnum
CREATE TYPE "KuendigungStatus" AS ENUM ('ERFASST', 'BESTAETIGT', 'ZURUECKGENOMMEN');

-- AlterEnum
ALTER TYPE "VertragsdokumentArt" ADD VALUE 'AUFHEBUNG';

-- AlterTable
ALTER TABLE "Aufgabe" ADD COLUMN     "aufhebungsvertragId" TEXT,
ADD COLUMN     "auszugSchritt" TEXT,
ADD COLUMN     "kuendigungId" TEXT;

-- AlterTable
ALTER TABLE "Mietverhaeltnis" ADD COLUMN     "kuendigungsausschlussBis" DATE,
ADD COLUMN     "kuendigungsfristMieterMonate" INTEGER;

-- AlterTable
ALTER TABLE "Vertragsunterschrift" ADD COLUMN     "aufhebungsvertragId" TEXT;

-- CreateTable
CREATE TABLE "Kuendigung" (
    "id" TEXT NOT NULL,
    "mietverhaeltnisId" TEXT NOT NULL,
    "von" "KuendigungVon" NOT NULL,
    "art" "KuendigungArt" NOT NULL,
    "form" "KuendigungForm" NOT NULL,
    "grund" TEXT,
    "datumSchreiben" DATE,
    "zugangAm" DATE NOT NULL,
    "gekuendigtZum" DATE,
    "ueberlassenAm" DATE,
    "festgelegtesEnde" DATE,
    "abweichungBegruendung" TEXT,
    "status" "KuendigungStatus" NOT NULL DEFAULT 'ERFASST',
    "berechnetesEnde" DATE,
    "rechenweg" TEXT,
    "gesetztesEnde" DATE,
    "vorigesEnde" DATE,
    "bestaetigtAm" DATE,
    "zurueckgenommenAm" DATE,
    "notiz" TEXT,
    "dokumentId" TEXT,
    "bestaetigungDokumentId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Kuendigung_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Aufhebungsvertrag" (
    "id" TEXT NOT NULL,
    "mietverhaeltnisId" TEXT NOT NULL,
    "angaben" JSONB NOT NULL,
    "vorlageVersion" TEXT NOT NULL,
    "status" "MietvertragStatus" NOT NULL DEFAULT 'ENTWURF',
    "dokumentId" TEXT,
    "erzeugtAm" TIMESTAMP(3),
    "gesetztesEnde" DATE,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Aufhebungsvertrag_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Kuendigung_mietverhaeltnisId_zugangAm_idx" ON "Kuendigung"("mietverhaeltnisId", "zugangAm");

-- CreateIndex
CREATE INDEX "Kuendigung_dokumentId_idx" ON "Kuendigung"("dokumentId");

-- CreateIndex
CREATE INDEX "Kuendigung_bestaetigungDokumentId_idx" ON "Kuendigung"("bestaetigungDokumentId");

-- CreateIndex
CREATE UNIQUE INDEX "Kuendigung_offen_key" ON "Kuendigung"("mietverhaeltnisId") WHERE (status <> 'ZURUECKGENOMMEN');

-- CreateIndex
CREATE INDEX "Aufhebungsvertrag_mietverhaeltnisId_idx" ON "Aufhebungsvertrag"("mietverhaeltnisId");

-- CreateIndex
CREATE INDEX "Aufhebungsvertrag_dokumentId_idx" ON "Aufhebungsvertrag"("dokumentId");

-- CreateIndex
CREATE INDEX "Aufgabe_kuendigungId_idx" ON "Aufgabe"("kuendigungId");

-- CreateIndex
CREATE INDEX "Aufgabe_aufhebungsvertragId_idx" ON "Aufgabe"("aufhebungsvertragId");

-- CreateIndex
CREATE UNIQUE INDEX "Vertragsunterschrift_aufhebungsvertragId_key" ON "Vertragsunterschrift"("aufhebungsvertragId");

-- AddForeignKey
ALTER TABLE "Aufgabe" ADD CONSTRAINT "Aufgabe_kuendigungId_fkey" FOREIGN KEY ("kuendigungId") REFERENCES "Kuendigung"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Aufgabe" ADD CONSTRAINT "Aufgabe_aufhebungsvertragId_fkey" FOREIGN KEY ("aufhebungsvertragId") REFERENCES "Aufhebungsvertrag"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vertragsunterschrift" ADD CONSTRAINT "Vertragsunterschrift_aufhebungsvertragId_fkey" FOREIGN KEY ("aufhebungsvertragId") REFERENCES "Aufhebungsvertrag"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Kuendigung" ADD CONSTRAINT "Kuendigung_mietverhaeltnisId_fkey" FOREIGN KEY ("mietverhaeltnisId") REFERENCES "Mietverhaeltnis"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Kuendigung" ADD CONSTRAINT "Kuendigung_dokumentId_fkey" FOREIGN KEY ("dokumentId") REFERENCES "Dokument"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Kuendigung" ADD CONSTRAINT "Kuendigung_bestaetigungDokumentId_fkey" FOREIGN KEY ("bestaetigungDokumentId") REFERENCES "Dokument"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Aufhebungsvertrag" ADD CONSTRAINT "Aufhebungsvertrag_mietverhaeltnisId_fkey" FOREIGN KEY ("mietverhaeltnisId") REFERENCES "Mietverhaeltnis"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Aufhebungsvertrag" ADD CONSTRAINT "Aufhebungsvertrag_dokumentId_fkey" FOREIGN KEY ("dokumentId") REFERENCES "Dokument"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Vereinbarte Frist des Mieters in Monaten
ALTER TABLE "Mietverhaeltnis" ADD CONSTRAINT "Mietverhaeltnis_kuendigungsfristMieter_check" CHECK ("kuendigungsfristMieterMonate" IS NULL OR "kuendigungsfristMieterMonate" BETWEEN 1 AND 12);

-- Bestätigt heißt: Das Mietende ist gesetzt und das Datum der Bestätigung festgehalten.
ALTER TABLE "Kuendigung" ADD CONSTRAINT "Kuendigung_bestaetigt_check" CHECK (status <> 'BESTAETIGT' OR ("gesetztesEnde" IS NOT NULL AND "bestaetigtAm" IS NOT NULL));

-- Exemplar eines Aufhebungsvertrags: Art und Verweis gehören zusammen. Der Vergleich als Text ist nötig, weil ein neuer
-- Enum-Wert in derselben Transaktion noch nicht verwendet werden darf.
ALTER TABLE "Vertragsunterschrift" ADD CONSTRAINT "Vertragsunterschrift_aufhebung_check" CHECK ((art::text = 'AUFHEBUNG') = ("aufhebungsvertragId" IS NOT NULL) AND NOT ("aufhebungsvertragId" IS NOT NULL AND "mietvertragsentwurfId" IS NOT NULL));
