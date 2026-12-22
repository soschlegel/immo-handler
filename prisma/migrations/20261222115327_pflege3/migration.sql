-- AlterTable
ALTER TABLE "GmailVerbindung" ADD COLUMN     "abrufGedaechtnis" JSONB;

-- CreateTable
CREATE TABLE "Systemzustand" (
    "schluessel" TEXT NOT NULL,
    "daten" JSONB NOT NULL,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Systemzustand_pkey" PRIMARY KEY ("schluessel")
);

-- CreateIndex
CREATE INDEX "AuditLog_aktion_zeitpunkt_idx" ON "AuditLog"("aktion", "zeitpunkt");

-- CreateIndex
CREATE INDEX "Job_typ_erstelltAm_idx" ON "Job"("typ", "erstelltAm");
