-- AlterTable
ALTER TABLE "MieterEinladung" ADD COLUMN     "bekannteZugaenge" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "eingeschraenktErstellt" BOOLEAN;

-- CreateTable
CREATE TABLE "MieterAnsicht" (
    "id" TEXT NOT NULL,
    "mieterId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "laeuftAbAm" TIMESTAMP(3) NOT NULL,
    "eingeloestAm" TIMESTAMP(3),
    "sitzungHash" TEXT,
    "sitzungBis" TIMESTAMP(3),
    "erstelltVonId" TEXT NOT NULL,

    CONSTRAINT "MieterAnsicht_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MieterImageAngaben" (
    "id" TEXT NOT NULL,
    "rechtliches" JSONB NOT NULL,
    "mitteilungen" BOOLEAN NOT NULL,
    "vapidOeffentlich" TEXT,
    "aboSchluessel" TEXT,
    "schonfristTage" INTEGER NOT NULL,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MieterImageAngaben_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MieterAnsicht_tokenHash_key" ON "MieterAnsicht"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "MieterAnsicht_sitzungHash_key" ON "MieterAnsicht"("sitzungHash");

-- CreateIndex
CREATE INDEX "MieterAnsicht_mieterId_idx" ON "MieterAnsicht"("mieterId");

-- AddForeignKey
ALTER TABLE "MieterAnsicht" ADD CONSTRAINT "MieterAnsicht_mieterId_fkey" FOREIGN KEY ("mieterId") REFERENCES "Mieter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Paket „mieteradresse“: genau eine Zeile.
ALTER TABLE "MieterImageAngaben" ADD CONSTRAINT "MieterImageAngaben_eine_zeile" CHECK ("id" = 'mieter');

-- Offene Einladungen: War die anlegende Person damals (= heute) eingeschränkt? Bei true kennt niemand die Zugänge von damals; der Eingang
-- der Mieter nimmt solche Links nur für Konten ohne weitere Zugänge an.
UPDATE "MieterEinladung" m SET "eingeschraenktErstellt" = EXISTS (
  SELECT 1 FROM "User" u JOIN "Einladung" e ON lower(e."email") = lower(u."email")
  WHERE u."id" = m."erstelltVonId" AND e."eingeschraenkt" AND e."rolle" <> 'ADMIN'
) WHERE m."eingeloestAm" IS NULL;
