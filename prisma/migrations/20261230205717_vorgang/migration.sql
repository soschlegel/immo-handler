-- Paket „vorgang“: E-Mails und Dokumente tragen zusätzlich zum Ort höchstens einen Vorgang (Schaden, Aufgabe, Neuvermietung, Interessent,
-- Kündigung). Rein ergänzend; eine Abrechnung ist weiterhin der Ort. Wird der Vorgang gelöscht, fällt nur der Verweis weg.
-- AlterTable
ALTER TABLE "Dokument" ADD COLUMN     "aufgabeId" TEXT,
ADD COLUMN     "interessentId" TEXT,
ADD COLUMN     "kuendigungId" TEXT,
ADD COLUMN     "neuvermietungId" TEXT;

-- AlterTable
ALTER TABLE "Email" ADD COLUMN     "aufgabeId" TEXT,
ADD COLUMN     "interessentId" TEXT,
ADD COLUMN     "kuendigungId" TEXT,
ADD COLUMN     "neuvermietungId" TEXT,
ADD COLUMN     "schadenId" TEXT;

-- CreateIndex
CREATE INDEX "Dokument_aufgabeId_idx" ON "Dokument"("aufgabeId");

-- CreateIndex
CREATE INDEX "Dokument_neuvermietungId_idx" ON "Dokument"("neuvermietungId");

-- CreateIndex
CREATE INDEX "Dokument_interessentId_idx" ON "Dokument"("interessentId");

-- CreateIndex
CREATE INDEX "Dokument_kuendigungId_idx" ON "Dokument"("kuendigungId");

-- CreateIndex
CREATE INDEX "Email_schadenId_idx" ON "Email"("schadenId");

-- CreateIndex
CREATE INDEX "Email_aufgabeId_idx" ON "Email"("aufgabeId");

-- CreateIndex
CREATE INDEX "Email_neuvermietungId_idx" ON "Email"("neuvermietungId");

-- CreateIndex
CREATE INDEX "Email_interessentId_idx" ON "Email"("interessentId");

-- CreateIndex
CREATE INDEX "Email_kuendigungId_idx" ON "Email"("kuendigungId");

-- AddForeignKey
ALTER TABLE "Dokument" ADD CONSTRAINT "Dokument_aufgabeId_fkey" FOREIGN KEY ("aufgabeId") REFERENCES "Aufgabe"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dokument" ADD CONSTRAINT "Dokument_neuvermietungId_fkey" FOREIGN KEY ("neuvermietungId") REFERENCES "Neuvermietung"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dokument" ADD CONSTRAINT "Dokument_interessentId_fkey" FOREIGN KEY ("interessentId") REFERENCES "Interessent"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dokument" ADD CONSTRAINT "Dokument_kuendigungId_fkey" FOREIGN KEY ("kuendigungId") REFERENCES "Kuendigung"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Email" ADD CONSTRAINT "Email_schadenId_fkey" FOREIGN KEY ("schadenId") REFERENCES "Schaden"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Email" ADD CONSTRAINT "Email_aufgabeId_fkey" FOREIGN KEY ("aufgabeId") REFERENCES "Aufgabe"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Email" ADD CONSTRAINT "Email_neuvermietungId_fkey" FOREIGN KEY ("neuvermietungId") REFERENCES "Neuvermietung"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Email" ADD CONSTRAINT "Email_interessentId_fkey" FOREIGN KEY ("interessentId") REFERENCES "Interessent"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Email" ADD CONSTRAINT "Email_kuendigungId_fkey" FOREIGN KEY ("kuendigungId") REFERENCES "Kuendigung"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Höchstens ein Vorgang je Eintrag
ALTER TABLE "Dokument" ADD CONSTRAINT "Dokument_vorgang_check" CHECK (num_nonnulls("schadenId", "aufgabeId", "neuvermietungId", "interessentId", "kuendigungId") <= 1);
ALTER TABLE "Email" ADD CONSTRAINT "Email_vorgang_check" CHECK (num_nonnulls("schadenId", "aufgabeId", "neuvermietungId", "interessentId", "kuendigungId") <= 1);

-- Geschützte Dokumente (Selbstauskunft, Nachweise) gehören zum Mietverhältnis und zu keinem anderen Vorgang
ALTER TABLE "Dokument" ADD CONSTRAINT "Dokument_geschuetzt_vorgang_check" CHECK (NOT "geschuetzt" OR num_nonnulls("aufgabeId", "neuvermietungId", "interessentId", "kuendigungId") = 0);
