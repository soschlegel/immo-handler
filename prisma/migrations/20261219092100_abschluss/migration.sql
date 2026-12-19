-- AlterEnum
ALTER TYPE "Kanal" ADD VALUE 'SYSTEM';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "letzteAnmeldungAm" TIMESTAMP(3);
