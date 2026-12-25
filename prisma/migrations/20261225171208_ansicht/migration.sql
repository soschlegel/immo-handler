-- Paket „ansicht“: persönliche Einstellungen der Oberfläche. Rein ergänzend.
-- (Zwei DROP INDEX, die Prisma für Teil-Indizes an "Vertragsunterschrift" vorschlug, sind von Hand entfernt.)

-- CreateEnum
CREATE TYPE "Ansicht" AS ENUM ('BEIDES', 'EIGENHEIM', 'VERMIETUNG');

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "ansicht" "Ansicht" NOT NULL DEFAULT 'BEIDES',
ADD COLUMN     "zuschnittVorschlagen" BOOLEAN NOT NULL DEFAULT true;
