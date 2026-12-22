-- CreateEnum
CREATE TYPE "Umlageschluessel" AS ENUM ('WOHNFLAECHE', 'PERSONEN', 'EINHEITEN', 'VERBRAUCH', 'MITEIGENTUM', 'HAUSVERWALTUNG', 'DIREKT', 'ANTEIL');

-- CreateEnum
CREATE TYPE "Kostenaufteilung" AS ENUM ('TAGE', 'ZAEHLER', 'GRADTAGE', 'GANZ');

-- CreateEnum
CREATE TYPE "VorauszahlungGrundlage" AS ENUM ('SOLL', 'GEZAHLT', 'EIGEN');

-- AlterEnum
ALTER TYPE "MietstufeGrund" ADD VALUE 'BETRIEBSKOSTEN';

-- AlterTable
ALTER TABLE "Abrechnung" ADD COLUMN     "personen" INTEGER,
ADD COLUMN     "vorauszahlungGrundlage" "VorauszahlungGrundlage",
ADD COLUMN     "vorauszahlungStufeId" TEXT;

-- AlterTable
ALTER TABLE "Abrechnungsposten" ADD COLUMN     "anteilNenner" DECIMAL(18,3),
ADD COLUMN     "anteilZaehler" DECIMAL(18,3),
ADD COLUMN     "aufteilung" "Kostenaufteilung",
ADD COLUMN     "aufteilungVermerk" TEXT,
ADD COLUMN     "buchungId" TEXT,
ADD COLUMN     "gesamtbetragCent" INTEGER,
ADD COLUMN     "grundlagePostenId" TEXT,
ADD COLUMN     "hauskostenpostenId" TEXT,
ADD COLUMN     "kostenart" INTEGER,
ADD COLUMN     "umlageschluessel" "Umlageschluessel",
ADD COLUMN     "zeitNenner" DECIMAL(18,3),
ADD COLUMN     "zeitZaehler" DECIMAL(18,3);

-- AlterTable
ALTER TABLE "Mietverhaeltnis" ADD COLUMN     "personen" INTEGER;

-- CreateTable
CREATE TABLE "Hauskosten" (
    "id" TEXT NOT NULL,
    "wohnobjektId" TEXT NOT NULL,
    "jahr" INTEGER NOT NULL,
    "zeitraumVon" DATE NOT NULL,
    "zeitraumBis" DATE NOT NULL,
    "notiz" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Hauskosten_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Hauskostenposten" (
    "id" TEXT NOT NULL,
    "hauskostenId" TEXT NOT NULL,
    "kostenart" INTEGER NOT NULL,
    "bezeichnung" TEXT NOT NULL,
    "betragCent" INTEGER NOT NULL,
    "umlageschluessel" "Umlageschluessel" NOT NULL,
    "zaehlerArt" "ZaehlerArt",
    "einzelbetraege" JSONB,
    "einheitIds" TEXT[],
    "buchungId" TEXT,
    "steuerermaessigung" "Steuerermaessigung",
    "lohnanteilCent" INTEGER,
    "reihenfolge" INTEGER NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Hauskostenposten_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Hauskosten_wohnobjektId_jahr_key" ON "Hauskosten"("wohnobjektId", "jahr");

-- CreateIndex
CREATE INDEX "Hauskostenposten_hauskostenId_reihenfolge_idx" ON "Hauskostenposten"("hauskostenId", "reihenfolge");

-- CreateIndex
CREATE INDEX "Hauskostenposten_buchungId_idx" ON "Hauskostenposten"("buchungId");

-- CreateIndex
CREATE INDEX "Abrechnungsposten_buchungId_idx" ON "Abrechnungsposten"("buchungId");

-- CreateIndex
CREATE INDEX "Abrechnungsposten_hauskostenpostenId_idx" ON "Abrechnungsposten"("hauskostenpostenId");

-- AddForeignKey
ALTER TABLE "Abrechnungsposten" ADD CONSTRAINT "Abrechnungsposten_buchungId_fkey" FOREIGN KEY ("buchungId") REFERENCES "Buchung"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Abrechnungsposten" ADD CONSTRAINT "Abrechnungsposten_hauskostenpostenId_fkey" FOREIGN KEY ("hauskostenpostenId") REFERENCES "Hauskostenposten"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Hauskosten" ADD CONSTRAINT "Hauskosten_wohnobjektId_fkey" FOREIGN KEY ("wohnobjektId") REFERENCES "Wohnobjekt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Hauskostenposten" ADD CONSTRAINT "Hauskostenposten_hauskostenId_fkey" FOREIGN KEY ("hauskostenId") REFERENCES "Hauskosten"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Hauskostenposten" ADD CONSTRAINT "Hauskostenposten_buchungId_fkey" FOREIGN KEY ("buchungId") REFERENCES "Buchung"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Paket „nebenkosten“: Prüfungen (stehen nicht im Prisma-Schema). Rein ergänzend: vorhandene Zeilen haben die neuen
-- Spalten leer und erfüllen jede Bedingung.
ALTER TABLE "Mietverhaeltnis" ADD CONSTRAINT "Mietverhaeltnis_personen" CHECK ("personen" IS NULL OR ("personen" >= 1 AND "personen" <= 99));
ALTER TABLE "Abrechnung" ADD CONSTRAINT "Abrechnung_personen" CHECK ("personen" IS NULL OR ("personen" >= 1 AND "personen" <= 99));
ALTER TABLE "Abrechnungsposten" ADD CONSTRAINT "Abrechnungsposten_kostenart" CHECK ("kostenart" IS NULL OR ("kostenart" >= 1 AND "kostenart" <= 17));
ALTER TABLE "Abrechnungsposten" ADD CONSTRAINT "Abrechnungsposten_anteil" CHECK (("anteilZaehler" IS NULL AND "anteilNenner" IS NULL) OR ("anteilZaehler" >= 0 AND "anteilNenner" > 0));
ALTER TABLE "Abrechnungsposten" ADD CONSTRAINT "Abrechnungsposten_zeit" CHECK (("zeitZaehler" IS NULL AND "zeitNenner" IS NULL) OR ("zeitZaehler" >= 0 AND "zeitNenner" > 0));
ALTER TABLE "Hauskosten" ADD CONSTRAINT "Hauskosten_zeitraum" CHECK ("zeitraumBis" >= "zeitraumVon");
ALTER TABLE "Hauskostenposten" ADD CONSTRAINT "Hauskostenposten_kostenart" CHECK ("kostenart" >= 1 AND "kostenart" <= 17);
ALTER TABLE "Hauskostenposten" ADD CONSTRAINT "Hauskostenposten_lohnanteil" CHECK ("lohnanteilCent" IS NULL OR ("lohnanteilCent" >= 0 AND "steuerermaessigung" IS NOT NULL));
