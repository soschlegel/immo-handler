-- AlterTable
ALTER TABLE "Uebergabeprotokoll" ADD COLUMN     "dokumentId" TEXT;

-- CreateIndex
CREATE INDEX "Uebergabeprotokoll_dokumentId_idx" ON "Uebergabeprotokoll"("dokumentId");

-- AddForeignKey
ALTER TABLE "Uebergabeprotokoll" ADD CONSTRAINT "Uebergabeprotokoll_dokumentId_fkey" FOREIGN KEY ("dokumentId") REFERENCES "Dokument"("id") ON DELETE SET NULL ON UPDATE CASCADE;
