-- Paket „pdfversand“: Mietangebot und Vertragsentwurf an Interessenten, beliebige Dokumente per E-Mail. Rein ergänzend.
-- (Zwei DROP INDEX, die Prisma für Teil-Indizes an "Vertragsunterschrift" vorschlug, sind von Hand entfernt.)

-- AlterEnum
ALTER TYPE "MailArt" ADD VALUE 'INTERESSENT';
ALTER TYPE "MailArt" ADD VALUE 'DOKUMENT';

-- AlterTable
ALTER TABLE "AusgehendeMail" ADD COLUMN     "interessentId" TEXT,
ADD COLUMN     "wohnobjektId" TEXT,
ADD COLUMN     "wohnungId" TEXT;

-- AlterTable
ALTER TABLE "AusgehenderAnhang" ADD COLUMN     "interessentSchreibenId" TEXT;

-- CreateIndex
CREATE INDEX "AusgehendeMail_interessentId_idx" ON "AusgehendeMail"("interessentId");

-- CreateIndex
CREATE INDEX "AusgehendeMail_wohnobjektId_idx" ON "AusgehendeMail"("wohnobjektId");

-- CreateIndex
CREATE INDEX "AusgehendeMail_wohnungId_idx" ON "AusgehendeMail"("wohnungId");

-- CreateIndex
CREATE INDEX "AusgehenderAnhang_interessentSchreibenId_idx" ON "AusgehenderAnhang"("interessentSchreibenId");

-- AddForeignKey
ALTER TABLE "AusgehendeMail" ADD CONSTRAINT "AusgehendeMail_interessentId_fkey" FOREIGN KEY ("interessentId") REFERENCES "Interessent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AusgehendeMail" ADD CONSTRAINT "AusgehendeMail_wohnobjektId_fkey" FOREIGN KEY ("wohnobjektId") REFERENCES "Wohnobjekt"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AusgehendeMail" ADD CONSTRAINT "AusgehendeMail_wohnungId_fkey" FOREIGN KEY ("wohnungId") REFERENCES "Wohnung"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AusgehenderAnhang" ADD CONSTRAINT "AusgehenderAnhang_interessentSchreibenId_fkey" FOREIGN KEY ("interessentSchreibenId") REFERENCES "InteressentSchreiben"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Prüfungen, die nicht im Prisma-Schema stehen (neben "AusgehendeMail_bezug" und "AusgehenderAnhang_quelle"). Vergleich als Text: Ein
-- neuer Wert der Aufzählung ist in derselben Transaktion noch nicht benutzbar.
ALTER TABLE "AusgehendeMail" ADD CONSTRAINT "AusgehendeMail_bezug_pdfversand" CHECK (
  ("interessentId" IS NULL OR "art"::text = 'INTERESSENT')
  AND (("wohnobjektId" IS NULL AND "wohnungId" IS NULL) OR "art"::text = 'DOKUMENT')
  AND ("wohnobjektId" IS NULL OR "wohnungId" IS NULL)
);
ALTER TABLE "AusgehenderAnhang" ADD CONSTRAINT "AusgehenderAnhang_quelle_pdfversand" CHECK ("interessentSchreibenId" IS NULL OR ("dokumentId" IS NULL AND "schadenFotoId" IS NULL));
