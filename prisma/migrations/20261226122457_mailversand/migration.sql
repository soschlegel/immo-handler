-- Paket „mailversand“: E-Mails aus der App senden, Versandwege je Eigentümer, Standard je Wohnobjekt. Rein ergänzend.
-- (Zwei DROP INDEX, die Prisma für Teil-Indizes an "Vertragsunterschrift" vorschlug, sind von Hand entfernt.)

-- CreateEnum
CREATE TYPE "MailWeg" AS ENUM ('GMAIL', 'SMTP');

-- CreateEnum
CREATE TYPE "SmtpSicherheit" AS ENUM ('TLS', 'STARTTLS');

-- CreateEnum
CREATE TYPE "MailArt" AS ENUM ('SCHREIBEN', 'AUFTRAG', 'ANTWORT', 'TEST');

-- CreateEnum
CREATE TYPE "MailStatus" AS ENUM ('ENTWURF', 'WIRD_GESENDET', 'GESENDET', 'FEHLGESCHLAGEN', 'UNKLAR');

-- AlterTable
ALTER TABLE "Email" ADD COLUMN     "referenzen" TEXT;

-- AlterTable
ALTER TABLE "GmailVerbindung" ADD COLUMN     "scopes" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "Versandweg" (
    "id" TEXT NOT NULL,
    "eigentuemerId" TEXT NOT NULL,
    "bezeichnung" TEXT NOT NULL,
    "art" "MailWeg" NOT NULL,
    "aktiv" BOOLEAN NOT NULL DEFAULT true,
    "absenderName" TEXT,
    "antwortAdresse" TEXT,
    "gmailNutzerId" TEXT,
    "gmailAdresse" TEXT,
    "smtpHost" TEXT,
    "smtpPort" INTEGER,
    "smtpSicherheit" "SmtpSicherheit",
    "smtpAdresse" TEXT,
    "smtpBenutzer" TEXT,
    "smtpPasswortVerschluesselt" TEXT,
    "smtpEigenesNetz" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Versandweg_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ObjektVersandweg" (
    "wohnobjektId" TEXT NOT NULL,
    "versandwegId" TEXT,
    "bezeichnung" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ObjektVersandweg_pkey" PRIMARY KEY ("wohnobjektId")
);

-- CreateTable
CREATE TABLE "AusgehendeMail" (
    "id" TEXT NOT NULL,
    "art" "MailArt" NOT NULL,
    "status" "MailStatus" NOT NULL DEFAULT 'ENTWURF',
    "an" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "betreff" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "mietverhaeltnisId" TEXT,
    "schadenId" TEXT,
    "emailId" TEXT,
    "inReplyTo" TEXT,
    "referenzen" TEXT,
    "versandwegId" TEXT,
    "weg" "MailWeg",
    "wegBezeichnung" TEXT,
    "absender" TEXT,
    "absenderName" TEXT,
    "antwortAn" TEXT,
    "messageId" TEXT,
    "gmailId" TEXT,
    "abgelehnt" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "versuchAm" TIMESTAMP(3),
    "gesendetAm" TIMESTAMP(3),
    "fehler" TEXT,
    "erstelltVonId" TEXT,
    "gesendetVonId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AusgehendeMail_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AusgehenderAnhang" (
    "id" TEXT NOT NULL,
    "mailId" TEXT NOT NULL,
    "dokumentId" TEXT,
    "schadenFotoId" TEXT,
    "name" TEXT NOT NULL,
    "mimeTyp" TEXT NOT NULL,
    "groesse" INTEGER NOT NULL,
    "reihenfolge" INTEGER NOT NULL,

    CONSTRAINT "AusgehenderAnhang_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Versandweg_gmailNutzerId_idx" ON "Versandweg"("gmailNutzerId");

-- CreateIndex
CREATE UNIQUE INDEX "Versandweg_eigentuemerId_bezeichnung_key" ON "Versandweg"("eigentuemerId", "bezeichnung");

-- CreateIndex
CREATE INDEX "ObjektVersandweg_versandwegId_idx" ON "ObjektVersandweg"("versandwegId");

-- CreateIndex
CREATE INDEX "AusgehendeMail_status_versuchAm_idx" ON "AusgehendeMail"("status", "versuchAm");

-- CreateIndex
CREATE INDEX "AusgehendeMail_mietverhaeltnisId_idx" ON "AusgehendeMail"("mietverhaeltnisId");

-- CreateIndex
CREATE INDEX "AusgehendeMail_schadenId_idx" ON "AusgehendeMail"("schadenId");

-- CreateIndex
CREATE INDEX "AusgehendeMail_emailId_idx" ON "AusgehendeMail"("emailId");

-- CreateIndex
CREATE INDEX "AusgehendeMail_versandwegId_idx" ON "AusgehendeMail"("versandwegId");

-- CreateIndex
CREATE INDEX "AusgehendeMail_erstelltVonId_idx" ON "AusgehendeMail"("erstelltVonId");

-- CreateIndex
CREATE INDEX "AusgehendeMail_gesendetVonId_idx" ON "AusgehendeMail"("gesendetVonId");

-- CreateIndex
CREATE INDEX "AusgehenderAnhang_mailId_reihenfolge_idx" ON "AusgehenderAnhang"("mailId", "reihenfolge");

-- CreateIndex
CREATE INDEX "AusgehenderAnhang_dokumentId_idx" ON "AusgehenderAnhang"("dokumentId");

-- CreateIndex
CREATE INDEX "AusgehenderAnhang_schadenFotoId_idx" ON "AusgehenderAnhang"("schadenFotoId");

-- AddForeignKey
ALTER TABLE "Versandweg" ADD CONSTRAINT "Versandweg_eigentuemerId_fkey" FOREIGN KEY ("eigentuemerId") REFERENCES "Eigentuemer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Versandweg" ADD CONSTRAINT "Versandweg_gmailNutzerId_fkey" FOREIGN KEY ("gmailNutzerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ObjektVersandweg" ADD CONSTRAINT "ObjektVersandweg_wohnobjektId_fkey" FOREIGN KEY ("wohnobjektId") REFERENCES "Wohnobjekt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ObjektVersandweg" ADD CONSTRAINT "ObjektVersandweg_versandwegId_fkey" FOREIGN KEY ("versandwegId") REFERENCES "Versandweg"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AusgehendeMail" ADD CONSTRAINT "AusgehendeMail_mietverhaeltnisId_fkey" FOREIGN KEY ("mietverhaeltnisId") REFERENCES "Mietverhaeltnis"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AusgehendeMail" ADD CONSTRAINT "AusgehendeMail_schadenId_fkey" FOREIGN KEY ("schadenId") REFERENCES "Schaden"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AusgehendeMail" ADD CONSTRAINT "AusgehendeMail_emailId_fkey" FOREIGN KEY ("emailId") REFERENCES "Email"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AusgehendeMail" ADD CONSTRAINT "AusgehendeMail_versandwegId_fkey" FOREIGN KEY ("versandwegId") REFERENCES "Versandweg"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AusgehendeMail" ADD CONSTRAINT "AusgehendeMail_erstelltVonId_fkey" FOREIGN KEY ("erstelltVonId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AusgehendeMail" ADD CONSTRAINT "AusgehendeMail_gesendetVonId_fkey" FOREIGN KEY ("gesendetVonId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AusgehenderAnhang" ADD CONSTRAINT "AusgehenderAnhang_mailId_fkey" FOREIGN KEY ("mailId") REFERENCES "AusgehendeMail"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AusgehenderAnhang" ADD CONSTRAINT "AusgehenderAnhang_dokumentId_fkey" FOREIGN KEY ("dokumentId") REFERENCES "Dokument"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AusgehenderAnhang" ADD CONSTRAINT "AusgehenderAnhang_schadenFotoId_fkey" FOREIGN KEY ("schadenFotoId") REFERENCES "SchadenFoto"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Prüfungen, die nicht im Prisma-Schema stehen
-- Angaben passen zur Art des Wegs
ALTER TABLE "Versandweg" ADD CONSTRAINT "Versandweg_art" CHECK (
  ("art" = 'GMAIL' AND "gmailNutzerId" IS NOT NULL AND "gmailAdresse" IS NOT NULL AND "smtpHost" IS NULL AND "smtpPasswortVerschluesselt" IS NULL)
  OR ("art" = 'SMTP' AND "gmailNutzerId" IS NULL AND "gmailAdresse" IS NULL AND "smtpHost" IS NOT NULL AND "smtpPort" BETWEEN 1 AND 65535 AND "smtpSicherheit" IS NOT NULL AND "smtpAdresse" IS NOT NULL)
);
-- Bezug passt zur Art (fällt er weg, ist er leer)
ALTER TABLE "AusgehendeMail" ADD CONSTRAINT "AusgehendeMail_bezug" CHECK (
  ("mietverhaeltnisId" IS NULL OR "art" = 'SCHREIBEN') AND ("schadenId" IS NULL OR "art" = 'AUFTRAG') AND ("emailId" IS NULL OR "art" = 'ANTWORT')
);
-- Ein Entwurf hat keinen Versuch, alles andere genau einen
ALTER TABLE "AusgehendeMail" ADD CONSTRAINT "AusgehendeMail_versuch" CHECK (("status" = 'ENTWURF') = ("versuchAm" IS NULL));
ALTER TABLE "AusgehendeMail" ADD CONSTRAINT "AusgehendeMail_gesendet" CHECK (("status" = 'GESENDET') = ("gesendetAm" IS NOT NULL));
-- Anhang höchstens aus einer Quelle
ALTER TABLE "AusgehenderAnhang" ADD CONSTRAINT "AusgehenderAnhang_quelle" CHECK ("dokumentId" IS NULL OR "schadenFotoId" IS NULL);
