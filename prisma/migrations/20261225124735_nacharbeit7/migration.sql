-- Paket „nacharbeit7“, rein ergänzend: tägliche Wiederholung offener Notfälle, Kontakte „für alle Objekte“, Push für Mieter.
-- Die von Prisma vorgeschlagenen DROP INDEX (Teil-Indizes aus „vertrag“, die nur in der Migration stehen) sind entfernt.

-- AlterTable
ALTER TABLE "Erinnerung" ADD COLUMN     "wiederholtAm" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Kontakt" ADD COLUMN     "fuerAlleObjekte" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "PushAbo" ADD COLUMN     "fuerMieter" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "MieterMitteilung" (
    "id" TEXT NOT NULL,
    "mietverhaeltnisId" TEXT NOT NULL,
    "anlass" TEXT NOT NULL,
    "bezugId" TEXT NOT NULL,
    "standAm" TIMESTAMP(3) NOT NULL,
    "zugestellt" BOOLEAN NOT NULL,
    "gesendetAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MieterMitteilung_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MieterMitteilung_mietverhaeltnisId_gesendetAm_idx" ON "MieterMitteilung"("mietverhaeltnisId", "gesendetAm");

-- CreateIndex
CREATE INDEX "MieterMitteilung_anlass_bezugId_gesendetAm_idx" ON "MieterMitteilung"("anlass", "bezugId", "gesendetAm");

-- AddForeignKey
ALTER TABLE "MieterMitteilung" ADD CONSTRAINT "MieterMitteilung_mietverhaeltnisId_fkey" FOREIGN KEY ("mietverhaeltnisId") REFERENCES "Mietverhaeltnis"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- „Für alle Objekte“ löst „hat keine Zuordnung“ ab: Bisher allgemeine Kontakte (ohne Mietverhältnis, ohne Objekt) bekommen das
-- Kennzeichen. Die alte Spalte zählt mit, damit ein Kontakt, den die Fassung davor am Objekt anlegt, nie allgemein wird.
UPDATE "Kontakt" k SET "fuerAlleObjekte" = true
WHERE k."mietverhaeltnisId" IS NULL AND k."wohnobjektId" IS NULL
  AND NOT EXISTS (SELECT 1 FROM "KontaktObjekt" o WHERE o."kontaktId" = k."id");

-- Ein Kontakt an einem Mietverhältnis (z. B. ein Bürge) gilt nie für alle Objekte: neue Spalte, von jeder Zeile erfüllt.
ALTER TABLE "Kontakt" ADD CONSTRAINT "Kontakt_fuer_alle_ohne_mietverhaeltnis" CHECK (NOT ("fuerAlleObjekte" AND "mietverhaeltnisId" IS NOT NULL));
