-- CreateEnum
CREATE TYPE "MietvertragStatus" AS ENUM ('ENTWURF', 'ERZEUGT');

-- CreateTable
CREATE TABLE "Vermieterangaben" (
    "id" TEXT NOT NULL,
    "wohnobjektId" TEXT,
    "name" TEXT NOT NULL,
    "anschrift" TEXT NOT NULL,
    "vertretenDurch" TEXT,
    "email" TEXT,
    "telefon" TEXT,
    "iban" TEXT,
    "kontoinhaber" TEXT,
    "bank" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Vermieterangaben_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Mietvertragsentwurf" (
    "id" TEXT NOT NULL,
    "mietverhaeltnisId" TEXT NOT NULL,
    "angaben" JSONB NOT NULL,
    "vorlageVersion" TEXT NOT NULL,
    "status" "MietvertragStatus" NOT NULL DEFAULT 'ENTWURF',
    "dokumentId" TEXT,
    "erzeugtAm" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Mietvertragsentwurf_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Vermieterangaben_wohnobjektId_key" ON "Vermieterangaben"("wohnobjektId");

-- CreateIndex
CREATE INDEX "Mietvertragsentwurf_mietverhaeltnisId_idx" ON "Mietvertragsentwurf"("mietverhaeltnisId");

-- CreateIndex
CREATE INDEX "Mietvertragsentwurf_dokumentId_idx" ON "Mietvertragsentwurf"("dokumentId");

-- AddForeignKey
ALTER TABLE "Vermieterangaben" ADD CONSTRAINT "Vermieterangaben_wohnobjektId_fkey" FOREIGN KEY ("wohnobjektId") REFERENCES "Wohnobjekt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mietvertragsentwurf" ADD CONSTRAINT "Mietvertragsentwurf_mietverhaeltnisId_fkey" FOREIGN KEY ("mietverhaeltnisId") REFERENCES "Mietverhaeltnis"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mietvertragsentwurf" ADD CONSTRAINT "Mietvertragsentwurf_dokumentId_fkey" FOREIGN KEY ("dokumentId") REFERENCES "Dokument"("id") ON DELETE SET NULL ON UPDATE CASCADE;
