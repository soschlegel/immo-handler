-- CreateEnum
CREATE TYPE "InteressentStand" AS ENUM ('ANFRAGE', 'BESICHTIGUNG_GEPLANT', 'BESICHTIGT', 'WILL_ANMIETEN', 'AUSGEWAEHLT', 'VERTRAG', 'ABGESAGT', 'ZURUECKGEZOGEN');

-- CreateEnum
CREATE TYPE "InteressentPhase" AS ENUM ('BESICHTIGUNG', 'ANMIETUNG', 'ENTSCHEIDUNG');

-- CreateEnum
CREATE TYPE "InteressentUnterlageArt" AS ENUM ('EINKOMMEN', 'BONITAET', 'KOSTENUEBERNAHME');

-- CreateEnum
CREATE TYPE "WohnungsgeberWeg" AS ENUM ('PAPIER', 'ELEKTRONISCH');

-- AlterTable
ALTER TABLE "Aufgabe" ADD COLUMN     "einzugSchritt" TEXT,
ADD COLUMN     "interessentId" TEXT;

-- AlterTable
ALTER TABLE "Mietverhaeltnis" ADD COLUMN     "wgbAusgestelltAm" DATE,
ADD COLUMN     "wgbWeg" "WohnungsgeberWeg",
ADD COLUMN     "wgbZuordnungsmerkmal" TEXT;

-- AlterTable
ALTER TABLE "Wohnobjekt" ADD COLUMN     "meldebehoerdeUrl" TEXT;

-- CreateTable
CREATE TABLE "Interessent" (
    "id" TEXT NOT NULL,
    "wohnungId" TEXT NOT NULL,
    "stand" "InteressentStand" NOT NULL DEFAULT 'ANFRAGE',
    "standSeit" DATE NOT NULL,
    "notiz" TEXT,
    "besichtigungAm" DATE,
    "besichtigungUm" TEXT,
    "wunschtermine" TEXT,
    "erwachsene" INTEGER,
    "kinder" INTEGER,
    "iban" TEXT,
    "kontoinhaber" TEXT,
    "notfallName" TEXT,
    "notfallTelefon" TEXT,
    "notfallBeziehung" TEXT,
    "angabenNeuAm" TIMESTAMP(3),
    "geprueftAm" TIMESTAMP(3),
    "loeschenAb" DATE,
    "pruefdatenLoeschenAb" DATE,
    "pruefdatenGeloeschtAm" TIMESTAMP(3),
    "mietverhaeltnisId" TEXT,
    "offenerLinkId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Interessent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MieterBankverbindung" (
    "id" TEXT NOT NULL,
    "mietverhaeltnisId" TEXT NOT NULL,
    "iban" TEXT NOT NULL,
    "kontoinhaber" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MieterBankverbindung_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InteressentPerson" (
    "id" TEXT NOT NULL,
    "interessentId" TEXT NOT NULL,
    "reihenfolge" INTEGER NOT NULL,
    "anrede" "MieterAnrede",
    "vorname" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "geburtsdatum" DATE,
    "anschrift" TEXT,
    "telefon" TEXT,
    "email" TEXT,

    CONSTRAINT "InteressentPerson_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InteressentLink" (
    "id" TEXT NOT NULL,
    "wohnungId" TEXT NOT NULL,
    "interessentId" TEXT,
    "phase" "InteressentPhase" NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "einstellungen" JSONB NOT NULL,
    "laeuftAbAm" TIMESTAMP(3) NOT NULL,
    "widerrufenAm" TIMESTAMP(3),
    "angaben" JSONB,
    "angabenAm" TIMESTAMP(3),
    "angabenFassung" INTEGER NOT NULL DEFAULT 0,
    "erstelltVonId" TEXT,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InteressentLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InteressentEingang" (
    "id" TEXT NOT NULL,
    "linkId" TEXT NOT NULL,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InteressentEingang_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InteressentUnterlage" (
    "id" TEXT NOT NULL,
    "interessentId" TEXT NOT NULL,
    "linkId" TEXT NOT NULL,
    "art" "InteressentUnterlageArt" NOT NULL,
    "dateiname" TEXT NOT NULL,
    "mimeTyp" TEXT NOT NULL,
    "groesse" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InteressentUnterlage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InteressentVerlauf" (
    "id" TEXT NOT NULL,
    "interessentId" TEXT NOT NULL,
    "vonStand" "InteressentStand",
    "nachStand" "InteressentStand",
    "notiz" TEXT,
    "nutzerId" TEXT,
    "ueberKey" BOOLEAN NOT NULL DEFAULT false,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InteressentVerlauf_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Interessent_wohnungId_stand_idx" ON "Interessent"("wohnungId", "stand");

-- CreateIndex
CREATE INDEX "Interessent_mietverhaeltnisId_idx" ON "Interessent"("mietverhaeltnisId");

-- CreateIndex
CREATE INDEX "Interessent_offenerLinkId_idx" ON "Interessent"("offenerLinkId");

-- CreateIndex
CREATE UNIQUE INDEX "MieterBankverbindung_mietverhaeltnisId_key" ON "MieterBankverbindung"("mietverhaeltnisId");

-- CreateIndex
CREATE UNIQUE INDEX "InteressentPerson_interessentId_reihenfolge_key" ON "InteressentPerson"("interessentId", "reihenfolge");

-- CreateIndex
CREATE UNIQUE INDEX "InteressentLink_tokenHash_key" ON "InteressentLink"("tokenHash");

-- CreateIndex
CREATE INDEX "InteressentLink_wohnungId_idx" ON "InteressentLink"("wohnungId");

-- CreateIndex
CREATE UNIQUE INDEX "InteressentLink_gueltig_je_phase_key" ON "InteressentLink"("interessentId", "phase") WHERE ("widerrufenAm" IS NULL);

-- CreateIndex
CREATE UNIQUE INDEX "InteressentLink_offen_je_einheit_key" ON "InteressentLink"("wohnungId") WHERE ("interessentId" IS NULL AND "widerrufenAm" IS NULL);

-- CreateIndex
CREATE INDEX "InteressentEingang_linkId_erstelltAm_idx" ON "InteressentEingang"("linkId", "erstelltAm");

-- CreateIndex
CREATE INDEX "InteressentUnterlage_interessentId_idx" ON "InteressentUnterlage"("interessentId");

-- CreateIndex
CREATE INDEX "InteressentUnterlage_linkId_idx" ON "InteressentUnterlage"("linkId");

-- CreateIndex
CREATE INDEX "InteressentUnterlage_sha256_idx" ON "InteressentUnterlage"("sha256");

-- CreateIndex
CREATE INDEX "InteressentVerlauf_interessentId_erstelltAm_idx" ON "InteressentVerlauf"("interessentId", "erstelltAm");

-- CreateIndex
CREATE INDEX "Aufgabe_interessentId_idx" ON "Aufgabe"("interessentId");

-- AddForeignKey
ALTER TABLE "Aufgabe" ADD CONSTRAINT "Aufgabe_interessentId_fkey" FOREIGN KEY ("interessentId") REFERENCES "Interessent"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Interessent" ADD CONSTRAINT "Interessent_wohnungId_fkey" FOREIGN KEY ("wohnungId") REFERENCES "Wohnung"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Interessent" ADD CONSTRAINT "Interessent_mietverhaeltnisId_fkey" FOREIGN KEY ("mietverhaeltnisId") REFERENCES "Mietverhaeltnis"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Interessent" ADD CONSTRAINT "Interessent_offenerLinkId_fkey" FOREIGN KEY ("offenerLinkId") REFERENCES "InteressentLink"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MieterBankverbindung" ADD CONSTRAINT "MieterBankverbindung_mietverhaeltnisId_fkey" FOREIGN KEY ("mietverhaeltnisId") REFERENCES "Mietverhaeltnis"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InteressentPerson" ADD CONSTRAINT "InteressentPerson_interessentId_fkey" FOREIGN KEY ("interessentId") REFERENCES "Interessent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InteressentLink" ADD CONSTRAINT "InteressentLink_wohnungId_fkey" FOREIGN KEY ("wohnungId") REFERENCES "Wohnung"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InteressentLink" ADD CONSTRAINT "InteressentLink_interessentId_fkey" FOREIGN KEY ("interessentId") REFERENCES "Interessent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InteressentEingang" ADD CONSTRAINT "InteressentEingang_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "InteressentLink"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InteressentUnterlage" ADD CONSTRAINT "InteressentUnterlage_interessentId_fkey" FOREIGN KEY ("interessentId") REFERENCES "Interessent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InteressentUnterlage" ADD CONSTRAINT "InteressentUnterlage_linkId_fkey" FOREIGN KEY ("linkId") REFERENCES "InteressentLink"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InteressentVerlauf" ADD CONSTRAINT "InteressentVerlauf_interessentId_fkey" FOREIGN KEY ("interessentId") REFERENCES "Interessent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- CHECK-Bedingungen (stehen nicht im Prisma-Schema)
-- Offene Links einer Einheit gibt es nur vor der Besichtigung.
ALTER TABLE "InteressentLink" ADD CONSTRAINT "InteressentLink_offen_nur_besichtigung_check" CHECK ("interessentId" IS NOT NULL OR "phase" = 'BESICHTIGUNG');
-- Vom Token steht nur der SHA-256 (64 Hex-Zeichen) in der Datenbank.
ALTER TABLE "InteressentLink" ADD CONSTRAINT "InteressentLink_tokenHash_check" CHECK ("tokenHash" ~ '^[0-9a-f]{64}$');
ALTER TABLE "Interessent" ADD CONSTRAINT "Interessent_personenzahl_check" CHECK (("erwachsene" IS NULL OR "erwachsene" BETWEEN 1 AND 20) AND ("kinder" IS NULL OR "kinder" BETWEEN 0 AND 20));
