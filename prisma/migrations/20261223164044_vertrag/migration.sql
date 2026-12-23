-- CreateEnum
CREATE TYPE "VertragsdokumentArt" AS ENUM ('VERTRAG', 'NACHTRAG', 'ANLAGE', 'SONSTIGES');

-- AlterTable
ALTER TABLE "Mietvertragsentwurf" ADD COLUMN     "unterschriftErinnerungAus" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "Vertragsunterschrift" (
    "id" TEXT NOT NULL,
    "mietverhaeltnisId" TEXT NOT NULL,
    "mietvertragsentwurfId" TEXT,
    "art" "VertragsdokumentArt" NOT NULL,
    "bezeichnung" TEXT,
    "dokumentId" TEXT,
    "unterschriebenAm" DATE NOT NULL,
    "vermieterUnterschrieben" BOOLEAN NOT NULL,
    "mieterUnterschrieben" BOOLEAN NOT NULL,
    "gueltigAb" DATE,
    "notiz" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Vertragsunterschrift_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Vertragsunterschrift_dokumentId_key" ON "Vertragsunterschrift"("dokumentId");

-- CreateIndex
CREATE INDEX "Vertragsunterschrift_mietverhaeltnisId_idx" ON "Vertragsunterschrift"("mietverhaeltnisId");

-- CreateIndex
CREATE INDEX "Vertragsunterschrift_mietvertragsentwurfId_idx" ON "Vertragsunterschrift"("mietvertragsentwurfId");

-- AddForeignKey
ALTER TABLE "Vertragsunterschrift" ADD CONSTRAINT "Vertragsunterschrift_mietverhaeltnisId_fkey" FOREIGN KEY ("mietverhaeltnisId") REFERENCES "Mietverhaeltnis"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vertragsunterschrift" ADD CONSTRAINT "Vertragsunterschrift_mietvertragsentwurfId_fkey" FOREIGN KEY ("mietvertragsentwurfId") REFERENCES "Mietvertragsentwurf"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vertragsunterschrift" ADD CONSTRAINT "Vertragsunterschrift_dokumentId_fkey" FOREIGN KEY ("dokumentId") REFERENCES "Dokument"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Paket „vertrag“: je erzeugtem Vertrag höchstens ein unterschriebenes Exemplar, je Mietverhältnis höchstens ein
-- gekennzeichneter extern erstellter Vertrag; mindestens eine Seite hat unterschrieben; Bezeichnung außer beim Vertrag.
CREATE UNIQUE INDEX "Vertragsunterschrift_vertrag_entwurf_key" ON "Vertragsunterschrift"("mietvertragsentwurfId") WHERE (art = 'VERTRAG' AND "mietvertragsentwurfId" IS NOT NULL);
CREATE UNIQUE INDEX "Vertragsunterschrift_vertrag_extern_key" ON "Vertragsunterschrift"("mietverhaeltnisId") WHERE (art = 'VERTRAG' AND "mietvertragsentwurfId" IS NULL);
ALTER TABLE "Vertragsunterschrift" ADD CONSTRAINT "Vertragsunterschrift_seite_check" CHECK ("vermieterUnterschrieben" OR "mieterUnterschrieben");
ALTER TABLE "Vertragsunterschrift" ADD CONSTRAINT "Vertragsunterschrift_bezeichnung_check" CHECK (art = 'VERTRAG' OR "bezeichnung" IS NOT NULL);
