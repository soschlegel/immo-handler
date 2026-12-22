-- CreateEnum
CREATE TYPE "KontoumsatzStatus" AS ENUM ('OFFEN', 'GEBUCHT', 'VERKNUEPFT', 'UEBERGANGEN');

-- CreateEnum
CREATE TYPE "KontoZuordnungArt" AS ENUM ('MIETVERHAELTNIS', 'DARLEHEN', 'HAUSGELD', 'GRUNDSTEUER');

-- CreateEnum
CREATE TYPE "KontoRegelArt" AS ENUM ('GEGENSEITE', 'IBAN', 'STICHWORT');

-- CreateTable
CREATE TABLE "Kontoimport" (
    "id" TEXT NOT NULL,
    "nutzerId" TEXT NOT NULL,
    "dateiname" TEXT NOT NULL,
    "dateiSha256" TEXT NOT NULL,
    "kontoMaske" TEXT,
    "zeilen" INTEGER NOT NULL,
    "vonDatum" DATE,
    "bisDatum" DATE,
    "gebucht" INTEGER NOT NULL DEFAULT 0,
    "bekannt" INTEGER NOT NULL DEFAULT 0,
    "pruefung" INTEGER NOT NULL DEFAULT 0,
    "uebergangen" INTEGER NOT NULL DEFAULT 0,
    "fehlerhaft" INTEGER NOT NULL DEFAULT 0,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Kontoimport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Kontoumsatz" (
    "id" TEXT NOT NULL,
    "importId" TEXT NOT NULL,
    "nutzerId" TEXT NOT NULL,
    "fingerabdruck" TEXT NOT NULL,
    "datum" DATE NOT NULL,
    "betragCent" INTEGER NOT NULL,
    "status" "KontoumsatzStatus" NOT NULL,
    "automatisch" BOOLEAN NOT NULL DEFAULT false,
    "buchungIds" TEXT[],
    "vorschlag" JSONB,
    "gegenseite" TEXT,
    "verwendungszweck" TEXT,
    "ibanHash" TEXT,
    "ibanMaske" TEXT,
    "gegenseiteHash" TEXT,
    "wohnungId" TEXT,
    "ruecklageCent" INTEGER,
    "erledigtAm" TIMESTAMP(3),
    "inhaltGeloeschtAm" TIMESTAMP(3),
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Kontoumsatz_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KontoZuordnung" (
    "id" TEXT NOT NULL,
    "art" "KontoZuordnungArt" NOT NULL,
    "ibanHash" TEXT,
    "ibanMaske" TEXT,
    "schluessel" TEXT,
    "wohnobjektId" TEXT,
    "wohnungId" TEXT,
    "mietverhaeltnisId" TEXT,
    "darlehenId" TEXT,
    "betragCent" INTEGER,
    "gueltigBis" DATE,
    "erstelltVon" TEXT NOT NULL,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KontoZuordnung_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KontoRegel" (
    "id" TEXT NOT NULL,
    "nutzerId" TEXT NOT NULL,
    "art" "KontoRegelArt" NOT NULL,
    "wertHash" TEXT,
    "stichwort" TEXT,
    "anzeige" TEXT NOT NULL,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KontoRegel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "KontoProfil" (
    "id" TEXT NOT NULL,
    "nutzerId" TEXT NOT NULL,
    "signatur" TEXT NOT NULL,
    "zuordnung" JSONB NOT NULL,
    "formate" JSONB,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "KontoProfil_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Kontoimport_nutzerId_erstelltAm_idx" ON "Kontoimport"("nutzerId", "erstelltAm");

-- CreateIndex
CREATE UNIQUE INDEX "Kontoumsatz_fingerabdruck_key" ON "Kontoumsatz"("fingerabdruck");

-- CreateIndex
CREATE INDEX "Kontoumsatz_nutzerId_status_idx" ON "Kontoumsatz"("nutzerId", "status");

-- CreateIndex
CREATE INDEX "Kontoumsatz_importId_idx" ON "Kontoumsatz"("importId");

-- CreateIndex
CREATE INDEX "Kontoumsatz_wohnungId_idx" ON "Kontoumsatz"("wohnungId");

-- CreateIndex
CREATE INDEX "Kontoumsatz_status_erstelltAm_idx" ON "Kontoumsatz"("status", "erstelltAm");

-- CreateIndex
CREATE INDEX "KontoZuordnung_ibanHash_idx" ON "KontoZuordnung"("ibanHash");

-- CreateIndex
CREATE INDEX "KontoZuordnung_art_schluessel_idx" ON "KontoZuordnung"("art", "schluessel");

-- CreateIndex
CREATE INDEX "KontoZuordnung_wohnobjektId_idx" ON "KontoZuordnung"("wohnobjektId");

-- CreateIndex
CREATE INDEX "KontoZuordnung_wohnungId_idx" ON "KontoZuordnung"("wohnungId");

-- CreateIndex
CREATE INDEX "KontoZuordnung_mietverhaeltnisId_idx" ON "KontoZuordnung"("mietverhaeltnisId");

-- CreateIndex
CREATE INDEX "KontoZuordnung_darlehenId_idx" ON "KontoZuordnung"("darlehenId");

-- CreateIndex
CREATE INDEX "KontoRegel_nutzerId_idx" ON "KontoRegel"("nutzerId");

-- CreateIndex
CREATE UNIQUE INDEX "KontoProfil_nutzerId_signatur_key" ON "KontoProfil"("nutzerId", "signatur");

-- AddForeignKey
ALTER TABLE "Kontoumsatz" ADD CONSTRAINT "Kontoumsatz_importId_fkey" FOREIGN KEY ("importId") REFERENCES "Kontoimport"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Paket „konto“: Bedingungen, die nicht im Prisma-Schema stehen
ALTER TABLE "Kontoumsatz" ADD CONSTRAINT "Kontoumsatz_betrag_check" CHECK ("betragCent" <> 0);
ALTER TABLE "Kontoumsatz" ADD CONSTRAINT "Kontoumsatz_ruecklage_check" CHECK ("ruecklageCent" IS NULL OR "ruecklageCent" >= 0);
ALTER TABLE "KontoZuordnung" ADD CONSTRAINT "KontoZuordnung_ort_check" CHECK (num_nonnulls("wohnobjektId", "wohnungId") = 1);
ALTER TABLE "KontoZuordnung" ADD CONSTRAINT "KontoZuordnung_angabe_check" CHECK ("ibanHash" IS NOT NULL OR "schluessel" IS NOT NULL);
ALTER TABLE "KontoRegel" ADD CONSTRAINT "KontoRegel_wert_check" CHECK ("wertHash" IS NOT NULL OR "stichwort" IS NOT NULL);
