-- Paket Gmail: Abruf, Zuordnung und Postfach (rein ergänzend).

-- AlterTable
ALTER TABLE "Email" ADD COLUMN     "cc" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "kontaktId" TEXT,
ADD COLUMN     "messageId" TEXT,
ADD COLUMN     "uebersprungeneAnhaenge" JSONB,
ADD COLUMN     "vonAdresse" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "zuordnungVonHand" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "GmailVerbindung" ADD COLUMN     "abrufLaeuftBis" TIMESTAMP(3),
ADD COLUMN     "erledigteAdressen" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "importMonate" INTEGER DEFAULT 12,
ADD COLUMN     "letzterVollstaendigerAbrufAm" TIMESTAMP(3),
ADD COLUMN     "letztesErgebnis" JSONB,
ADD COLUMN     "neuVerbindenNoetig" BOOLEAN NOT NULL DEFAULT false;

-- CreateIndex
CREATE INDEX "Email_vonAdresse_idx" ON "Email"("vonAdresse");

-- CreateIndex
CREATE INDEX "Email_kontaktId_idx" ON "Email"("kontaktId");

-- AddForeignKey
ALTER TABLE "Email" ADD CONSTRAINT "Email_kontaktId_fkey" FOREIGN KEY ("kontaktId") REFERENCES "Kontakt"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Vorhandene E-Mails: Absender-Adresse aus "Name <adresse>" bzw. der ganzen Angabe übernehmen.
UPDATE "Email" SET "vonAdresse" = lower(trim(coalesce(substring("von" from '<([^<>]+)>'), "von"))) WHERE "vonAdresse" = '';
