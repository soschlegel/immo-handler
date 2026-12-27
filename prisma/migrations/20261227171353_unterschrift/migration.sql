-- Paket „unterschrift“: Unterschriftsbild je Eigentümer, Vermerk am erzeugten Dokument. Rein ergänzend.

-- AlterTable
ALTER TABLE "Dokument" ADD COLUMN     "mitUnterschriftsbild" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "InteressentSchreiben" ADD COLUMN     "mitUnterschriftsbild" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "Unterschriftsbild" (
    "eigentuemerId" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "breite" INTEGER NOT NULL,
    "hoehe" INTEGER NOT NULL,
    "vorgaben" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Unterschriftsbild_pkey" PRIMARY KEY ("eigentuemerId")
);

-- CreateIndex
CREATE INDEX "Unterschriftsbild_sha256_idx" ON "Unterschriftsbild"("sha256");

-- AddForeignKey
ALTER TABLE "Unterschriftsbild" ADD CONSTRAINT "Unterschriftsbild_eigentuemerId_fkey" FOREIGN KEY ("eigentuemerId") REFERENCES "Eigentuemer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
