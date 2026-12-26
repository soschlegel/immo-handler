-- Paket „mailversand“: E-Mails aus der App senden. Rein ergänzend.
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
CREATE TABLE "Mailversand" (
    "id" TEXT NOT NULL DEFAULT 'app',
    "weg" "MailWeg",
    "absenderName" TEXT,
    "antwortAdresse" TEXT,
    "gmailVerbindungId" TEXT,
    "smtpHost" TEXT,
    "smtpPort" INTEGER,
    "smtpSicherheit" "SmtpSicherheit",
    "smtpBenutzer" TEXT,
    "smtpPasswortVerschluesselt" TEXT,
    "smtpAdresse" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Mailversand_pkey" PRIMARY KEY ("id")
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
    "weg" "MailWeg",
    "absender" TEXT,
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
CREATE UNIQUE INDEX "Mailversand_gmailVerbindungId_key" ON "Mailversand"("gmailVerbindungId");

-- CreateIndex
CREATE INDEX "AusgehendeMail_status_versuchAm_idx" ON "AusgehendeMail"("status", "versuchAm");

-- CreateIndex
CREATE INDEX "AusgehendeMail_mietverhaeltnisId_idx" ON "AusgehendeMail"("mietverhaeltnisId");

-- CreateIndex
CREATE INDEX "AusgehendeMail_schadenId_idx" ON "AusgehendeMail"("schadenId");

-- CreateIndex
CREATE INDEX "AusgehendeMail_emailId_idx" ON "AusgehendeMail"("emailId");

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
ALTER TABLE "Mailversand" ADD CONSTRAINT "Mailversand_gmailVerbindungId_fkey" FOREIGN KEY ("gmailVerbindungId") REFERENCES "GmailVerbindung"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AusgehendeMail" ADD CONSTRAINT "AusgehendeMail_mietverhaeltnisId_fkey" FOREIGN KEY ("mietverhaeltnisId") REFERENCES "Mietverhaeltnis"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AusgehendeMail" ADD CONSTRAINT "AusgehendeMail_schadenId_fkey" FOREIGN KEY ("schadenId") REFERENCES "Schaden"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AusgehendeMail" ADD CONSTRAINT "AusgehendeMail_emailId_fkey" FOREIGN KEY ("emailId") REFERENCES "Email"("id") ON DELETE SET NULL ON UPDATE CASCADE;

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
-- höchstens eine Zeile Einstellung
ALTER TABLE "Mailversand" ADD CONSTRAINT "Mailversand_eine_zeile" CHECK ("id" = 'app');
ALTER TABLE "Mailversand" ADD CONSTRAINT "Mailversand_port" CHECK ("smtpPort" IS NULL OR "smtpPort" BETWEEN 1 AND 65535);
-- Bezug passt zur Art (fällt er weg, ist er leer)
ALTER TABLE "AusgehendeMail" ADD CONSTRAINT "AusgehendeMail_bezug" CHECK (
  ("mietverhaeltnisId" IS NULL OR "art" = 'SCHREIBEN') AND ("schadenId" IS NULL OR "art" = 'AUFTRAG') AND ("emailId" IS NULL OR "art" = 'ANTWORT')
);
-- Ein Entwurf hat keinen Versuch, alles andere genau einen
ALTER TABLE "AusgehendeMail" ADD CONSTRAINT "AusgehendeMail_versuch" CHECK (("status" = 'ENTWURF') = ("versuchAm" IS NULL));
ALTER TABLE "AusgehendeMail" ADD CONSTRAINT "AusgehendeMail_gesendet" CHECK (("status" = 'GESENDET') = ("gesendetAm" IS NOT NULL));
-- Anhang höchstens aus einer Quelle
ALTER TABLE "AusgehenderAnhang" ADD CONSTRAINT "AusgehenderAnhang_quelle" CHECK ("dokumentId" IS NULL OR "schadenFotoId" IS NULL);
