-- AlterTable
ALTER TABLE "User" ADD COLUMN     "erinnerungsEinstellungen" JSONB;

-- CreateTable
CREATE TABLE "Erinnerung" (
    "id" TEXT NOT NULL,
    "nutzerId" TEXT NOT NULL,
    "schluessel" TEXT NOT NULL,
    "kette" TEXT,
    "anlass" TEXT NOT NULL,
    "bezugId" TEXT,
    "datum" DATE NOT NULL,
    "daten" JSONB,
    "erzeugtAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "gelesenAm" TIMESTAMP(3),
    "erledigtAm" TIMESTAMP(3),
    "gesendetAm" TIMESTAMP(3),

    CONSTRAINT "Erinnerung_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PushAbo" (
    "id" TEXT NOT NULL,
    "nutzerId" TEXT NOT NULL,
    "endpunktHash" TEXT NOT NULL,
    "abo" TEXT NOT NULL,
    "host" TEXT NOT NULL,
    "geraet" TEXT NOT NULL,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "zuletztAm" TIMESTAMP(3),

    CONSTRAINT "PushAbo_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Erinnerung_nutzerId_erledigtAm_idx" ON "Erinnerung"("nutzerId", "erledigtAm");

-- CreateIndex
CREATE UNIQUE INDEX "Erinnerung_nutzerId_schluessel_key" ON "Erinnerung"("nutzerId", "schluessel");

-- CreateIndex
CREATE UNIQUE INDEX "PushAbo_endpunktHash_key" ON "PushAbo"("endpunktHash");

-- CreateIndex
CREATE INDEX "PushAbo_nutzerId_idx" ON "PushAbo"("nutzerId");

-- AddForeignKey
ALTER TABLE "Erinnerung" ADD CONSTRAINT "Erinnerung_nutzerId_fkey" FOREIGN KEY ("nutzerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PushAbo" ADD CONSTRAINT "PushAbo_nutzerId_fkey" FOREIGN KEY ("nutzerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
