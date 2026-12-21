-- CreateEnum
CREATE TYPE "AuslesevorschlagArt" AS ENUM ('EXPOSE', 'VERGLEICHSMIETE');

-- CreateEnum
CREATE TYPE "AuslesevorschlagQuelle" AS ENUM ('KI', 'ASSISTENT');

-- CreateEnum
CREATE TYPE "AuslesevorschlagStatus" AS ENUM ('LAEUFT', 'OFFEN', 'FEHLER', 'UEBERNOMMEN', 'VERWORFEN');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "DokumentKategorie" ADD VALUE 'KAUFEXPOSE';
ALTER TYPE "DokumentKategorie" ADD VALUE 'MIETSPIEGEL';

-- AlterTable
ALTER TABLE "Wohnobjekt" ADD COLUMN     "kappungsgrenze15" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "mietpreisbremse" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "vergleichsmieteBisCent" INTEGER,
ADD COLUMN     "vergleichsmieteDokumentId" TEXT,
ADD COLUMN     "vergleichsmieteMittelCent" INTEGER,
ADD COLUMN     "vergleichsmieteQuelle" TEXT,
ADD COLUMN     "vergleichsmieteStand" DATE,
ADD COLUMN     "vergleichsmieteVonCent" INTEGER;

-- AlterTable
ALTER TABLE "Wohnung" ADD COLUMN     "vergleichsmieteBisCent" INTEGER,
ADD COLUMN     "vergleichsmieteDokumentId" TEXT,
ADD COLUMN     "vergleichsmieteMittelCent" INTEGER,
ADD COLUMN     "vergleichsmieteQuelle" TEXT,
ADD COLUMN     "vergleichsmieteStand" DATE,
ADD COLUMN     "vergleichsmieteVonCent" INTEGER;

-- CreateTable
CREATE TABLE "Auslesevorschlag" (
    "id" TEXT NOT NULL,
    "art" "AuslesevorschlagArt" NOT NULL,
    "quelle" "AuslesevorschlagQuelle" NOT NULL,
    "status" "AuslesevorschlagStatus" NOT NULL DEFAULT 'OFFEN',
    "wohnobjektId" TEXT NOT NULL,
    "wohnungId" TEXT,
    "dokumentId" TEXT,
    "daten" JSONB,
    "fehler" TEXT,
    "auswerter" TEXT,
    "grundlage" "KiGrundlage",
    "erstelltVonId" TEXT,
    "keyPraefix" TEXT,
    "erledigtAm" TIMESTAMP(3),
    "erledigtVonId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Auslesevorschlag_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Auslesevorschlag_wohnobjektId_status_idx" ON "Auslesevorschlag"("wohnobjektId", "status");

-- CreateIndex
CREATE INDEX "Auslesevorschlag_dokumentId_idx" ON "Auslesevorschlag"("dokumentId");

-- AddForeignKey
ALTER TABLE "Auslesevorschlag" ADD CONSTRAINT "Auslesevorschlag_wohnobjektId_fkey" FOREIGN KEY ("wohnobjektId") REFERENCES "Wohnobjekt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Auslesevorschlag" ADD CONSTRAINT "Auslesevorschlag_wohnungId_fkey" FOREIGN KEY ("wohnungId") REFERENCES "Wohnung"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Vergleichsmiete je m² in Cent: Spanne von ≤ bis (beide oder keine), Mittelwert nur mit Spanne und innerhalb
ALTER TABLE "Wohnobjekt" ADD CONSTRAINT "Wohnobjekt_vergleichsmiete" CHECK (
  ("vergleichsmieteVonCent" IS NULL AND "vergleichsmieteBisCent" IS NULL AND "vergleichsmieteMittelCent" IS NULL)
  OR ("vergleichsmieteVonCent" IS NOT NULL AND "vergleichsmieteBisCent" IS NOT NULL
      AND "vergleichsmieteVonCent" >= 0 AND "vergleichsmieteVonCent" <= "vergleichsmieteBisCent"
      AND "vergleichsmieteBisCent" <= 100000
      AND ("vergleichsmieteMittelCent" IS NULL OR ("vergleichsmieteMittelCent" >= "vergleichsmieteVonCent" AND "vergleichsmieteMittelCent" <= "vergleichsmieteBisCent")))
);
ALTER TABLE "Wohnung" ADD CONSTRAINT "Wohnung_vergleichsmiete" CHECK (
  ("vergleichsmieteVonCent" IS NULL AND "vergleichsmieteBisCent" IS NULL AND "vergleichsmieteMittelCent" IS NULL)
  OR ("vergleichsmieteVonCent" IS NOT NULL AND "vergleichsmieteBisCent" IS NOT NULL
      AND "vergleichsmieteVonCent" >= 0 AND "vergleichsmieteVonCent" <= "vergleichsmieteBisCent"
      AND "vergleichsmieteBisCent" <= 100000
      AND ("vergleichsmieteMittelCent" IS NULL OR ("vergleichsmieteMittelCent" >= "vergleichsmieteVonCent" AND "vergleichsmieteMittelCent" <= "vergleichsmieteBisCent")))
);

-- Vorschläge: Einheit nur bei Vergleichsmiete; Daten bei offenen und erledigten (übernommen) Vorschlägen
ALTER TABLE "Auslesevorschlag" ADD CONSTRAINT "Auslesevorschlag_einheit" CHECK ("wohnungId" IS NULL OR "art" = 'VERGLEICHSMIETE');
ALTER TABLE "Auslesevorschlag" ADD CONSTRAINT "Auslesevorschlag_daten" CHECK ("status" NOT IN ('OFFEN', 'UEBERNOMMEN') OR "daten" IS NOT NULL);
ALTER TABLE "Auslesevorschlag" ADD CONSTRAINT "Auslesevorschlag_erledigt" CHECK (("status" IN ('UEBERNOMMEN', 'VERWORFEN')) = ("erledigtAm" IS NOT NULL));
