-- CreateEnum
CREATE TYPE "FreigabeRecht" AS ENUM ('LESEN', 'BEARBEITEN');

-- AlterTable
ALTER TABLE "Einladung" ADD COLUMN     "eingeschraenkt" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Email" ADD COLUMN     "abgerufenVonId" TEXT;

-- CreateTable
CREATE TABLE "EinladungEigentuemer" (
    "einladungId" TEXT NOT NULL,
    "eigentuemerId" TEXT NOT NULL,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EinladungEigentuemer_pkey" PRIMARY KEY ("einladungId","eigentuemerId")
);

-- CreateTable
CREATE TABLE "ObjektFreigabe" (
    "id" TEXT NOT NULL,
    "einladungId" TEXT NOT NULL,
    "wohnobjektId" TEXT NOT NULL,
    "recht" "FreigabeRecht" NOT NULL,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ObjektFreigabe_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EinladungEigentuemer_eigentuemerId_idx" ON "EinladungEigentuemer"("eigentuemerId");

-- CreateIndex
CREATE INDEX "ObjektFreigabe_wohnobjektId_idx" ON "ObjektFreigabe"("wohnobjektId");

-- CreateIndex
CREATE UNIQUE INDEX "ObjektFreigabe_einladungId_wohnobjektId_key" ON "ObjektFreigabe"("einladungId", "wohnobjektId");

-- CreateIndex
CREATE INDEX "Email_abgerufenVonId_idx" ON "Email"("abgerufenVonId");

-- AddForeignKey
ALTER TABLE "EinladungEigentuemer" ADD CONSTRAINT "EinladungEigentuemer_einladungId_fkey" FOREIGN KEY ("einladungId") REFERENCES "Einladung"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EinladungEigentuemer" ADD CONSTRAINT "EinladungEigentuemer_eigentuemerId_fkey" FOREIGN KEY ("eigentuemerId") REFERENCES "Eigentuemer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ObjektFreigabe" ADD CONSTRAINT "ObjektFreigabe_einladungId_fkey" FOREIGN KEY ("einladungId") REFERENCES "Einladung"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ObjektFreigabe" ADD CONSTRAINT "ObjektFreigabe_wohnobjektId_fkey" FOREIGN KEY ("wohnobjektId") REFERENCES "Wohnobjekt"("id") ON DELETE CASCADE ON UPDATE CASCADE;
