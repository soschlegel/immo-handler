-- AlterEnum
ALTER TYPE "Rolle" ADD VALUE 'MIETER';

-- AlterTable
ALTER TABLE "Dokument" ADD COLUMN     "fuerMieter" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Kontakt" ADD COLUMN     "fuerMieter" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Session" ADD COLUMN     "zweiterFaktorBestaetigtAm" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "fehlversuche" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "gesperrtBis" TIMESTAMP(3),
ADD COLUMN     "passwortHash" TEXT,
ADD COLUMN     "totpAktivSeit" TIMESTAMP(3),
ADD COLUMN     "totpGeheimnisVerschluesselt" TEXT,
ADD COLUMN     "totpLetzterSchritt" INTEGER;

-- CreateTable
CREATE TABLE "WiederherstellungsCode" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "benutztAm" TIMESTAMP(3),
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WiederherstellungsCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MieterZugang" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "mieterId" TEXT NOT NULL,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "gesperrtAm" TIMESTAMP(3),

    CONSTRAINT "MieterZugang_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MieterEinladung" (
    "id" TEXT NOT NULL,
    "mieterId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "laeuftAbAm" TIMESTAMP(3) NOT NULL,
    "eingeloestAm" TIMESTAMP(3),
    "erstelltVonId" TEXT NOT NULL,

    CONSTRAINT "MieterEinladung_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WiederherstellungsCode_userId_idx" ON "WiederherstellungsCode"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "MieterZugang_mieterId_key" ON "MieterZugang"("mieterId");

-- CreateIndex
CREATE INDEX "MieterZugang_userId_idx" ON "MieterZugang"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "MieterEinladung_tokenHash_key" ON "MieterEinladung"("tokenHash");

-- CreateIndex
CREATE INDEX "MieterEinladung_mieterId_idx" ON "MieterEinladung"("mieterId");

-- AddForeignKey
ALTER TABLE "WiederherstellungsCode" ADD CONSTRAINT "WiederherstellungsCode_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MieterZugang" ADD CONSTRAINT "MieterZugang_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MieterZugang" ADD CONSTRAINT "MieterZugang_mieterId_fkey" FOREIGN KEY ("mieterId") REFERENCES "Mieter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MieterEinladung" ADD CONSTRAINT "MieterEinladung_mieterId_fkey" FOREIGN KEY ("mieterId") REFERENCES "Mieter"("id") ON DELETE CASCADE ON UPDATE CASCADE;
