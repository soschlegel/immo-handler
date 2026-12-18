-- CreateEnum
CREATE TYPE "Rolle" AS ENUM ('VIEWER', 'EDITOR', 'ADMIN');

-- CreateEnum
CREATE TYPE "KeyScope" AS ENUM ('READ', 'WRITE');

-- CreateEnum
CREATE TYPE "Kanal" AS ENUM ('WEB', 'KEY');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('OFFEN', 'LAEUFT', 'FERTIG', 'FEHLER');

-- CreateEnum
CREATE TYPE "AbrechnungsArt" AS ENUM ('HAUSGELD', 'NEBENKOSTEN');

-- CreateEnum
CREATE TYPE "AbrechnungsStatus" AS ENUM ('ENTWURF', 'ERHALTEN', 'VERSENDET', 'ERLEDIGT');

-- CreateEnum
CREATE TYPE "DokumentKategorie" AS ENUM ('KAUFVERTRAG', 'MIETVERTRAG', 'KORRESPONDENZ', 'ABRECHNUNG', 'RECHNUNG', 'PROTOKOLL', 'SONSTIGES');

-- CreateEnum
CREATE TYPE "KiStatus" AS ENUM ('KEINE', 'LAEUFT', 'FERTIG', 'FEHLER');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "email" TEXT NOT NULL,
    "emailVerified" TIMESTAMP(3),
    "image" TEXT,
    "rolle" "Rolle" NOT NULL DEFAULT 'VIEWER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Account" (
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "providerAccountId" TEXT NOT NULL,
    "refresh_token" TEXT,
    "access_token" TEXT,
    "expires_at" INTEGER,
    "token_type" TEXT,
    "scope" TEXT,
    "id_token" TEXT,
    "session_state" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("provider","providerAccountId")
);

-- CreateTable
CREATE TABLE "Session" (
    "sessionToken" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL
);

-- CreateTable
CREATE TABLE "VerificationToken" (
    "identifier" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VerificationToken_pkey" PRIMARY KEY ("identifier","token")
);

-- CreateTable
CREATE TABLE "Einladung" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "rolle" "Rolle" NOT NULL DEFAULT 'VIEWER',
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Einladung_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ApiKey" (
    "id" TEXT NOT NULL,
    "nutzerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "praefix" TEXT NOT NULL,
    "hash" TEXT NOT NULL,
    "scope" "KeyScope" NOT NULL,
    "laeuftAbAm" TIMESTAMP(3),
    "zuletztGenutztAm" TIMESTAMP(3),
    "widerrufenAm" TIMESTAMP(3),
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ApiKey_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "zeitpunkt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nutzerId" TEXT,
    "kanal" "Kanal" NOT NULL,
    "keyPraefix" TEXT,
    "aktion" TEXT NOT NULL,
    "objektArt" TEXT NOT NULL,
    "objektId" TEXT NOT NULL,
    "details" JSONB,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Job" (
    "id" TEXT NOT NULL,
    "typ" TEXT NOT NULL,
    "nutzlast" JSONB NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'OFFEN',
    "versuche" INTEGER NOT NULL DEFAULT 0,
    "naechsterVersuchAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "gesperrtBis" TIMESTAMP(3),
    "fehler" TEXT,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Job_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Hausverwaltung" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "ansprechpartner" TEXT,
    "email" TEXT,
    "telefon" TEXT,
    "anschrift" TEXT,
    "notiz" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Hausverwaltung_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Wohnobjekt" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "strasse" TEXT NOT NULL,
    "plz" TEXT NOT NULL,
    "ort" TEXT NOT NULL,
    "baujahr" INTEGER,
    "hausverwaltungId" TEXT,
    "notiz" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Wohnobjekt_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Wohnung" (
    "id" TEXT NOT NULL,
    "wohnobjektId" TEXT NOT NULL,
    "bezeichnung" TEXT NOT NULL,
    "lage" TEXT,
    "wegNummer" TEXT,
    "miteigentumsanteil" TEXT,
    "wohnflaecheQm" DECIMAL(8,2),
    "zimmer" DECIMAL(4,1),
    "kaufdatum" DATE,
    "kaufpreisCent" INTEGER,
    "notar" TEXT,
    "grundbuch" TEXT,
    "notiz" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Wohnung_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Mietverhaeltnis" (
    "id" TEXT NOT NULL,
    "wohnungId" TEXT NOT NULL,
    "beginn" DATE NOT NULL,
    "ende" DATE,
    "kaltmieteCent" INTEGER NOT NULL,
    "nebenkostenVorauszahlungCent" INTEGER,
    "kautionCent" INTEGER,
    "notiz" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Mietverhaeltnis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Mieter" (
    "id" TEXT NOT NULL,
    "mietverhaeltnisId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "telefon" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Mieter_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Abrechnung" (
    "id" TEXT NOT NULL,
    "art" "AbrechnungsArt" NOT NULL,
    "jahr" INTEGER NOT NULL,
    "zeitraumVon" DATE NOT NULL,
    "zeitraumBis" DATE NOT NULL,
    "wohnungId" TEXT NOT NULL,
    "mietverhaeltnisId" TEXT,
    "grundlageId" TEXT,
    "status" "AbrechnungsStatus" NOT NULL DEFAULT 'ENTWURF',
    "gesamtCent" INTEGER,
    "umlagefaehigCent" INTEGER,
    "nichtUmlagefaehigCent" INTEGER,
    "vorauszahlungenCent" INTEGER,
    "ergebnisCent" INTEGER,
    "notiz" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Abrechnung_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Abrechnungsposten" (
    "id" TEXT NOT NULL,
    "abrechnungId" TEXT NOT NULL,
    "bezeichnung" TEXT NOT NULL,
    "betragCent" INTEGER NOT NULL,
    "umlagefaehig" BOOLEAN NOT NULL,
    "schluessel" TEXT,
    "reihenfolge" INTEGER NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Abrechnungsposten_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Dokument" (
    "id" TEXT NOT NULL,
    "titel" TEXT NOT NULL,
    "kategorie" "DokumentKategorie" NOT NULL,
    "datum" DATE,
    "dateiname" TEXT NOT NULL,
    "mimeTyp" TEXT NOT NULL,
    "groesse" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "text" TEXT,
    "notiz" TEXT,
    "kiStatus" "KiStatus" NOT NULL DEFAULT 'KEINE',
    "kiErgebnis" JSONB,
    "kiZusammenfassung" TEXT,
    "wohnobjektId" TEXT,
    "wohnungId" TEXT,
    "mietverhaeltnisId" TEXT,
    "abrechnungId" TEXT,
    "emailId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Dokument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GmailVerbindung" (
    "id" TEXT NOT NULL,
    "nutzerId" TEXT NOT NULL,
    "adresse" TEXT NOT NULL,
    "refreshTokenVerschluesselt" TEXT NOT NULL,
    "historyId" TEXT,
    "letzterAbrufAm" TIMESTAMP(3),
    "letzterFehler" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GmailVerbindung_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailRegel" (
    "id" TEXT NOT NULL,
    "muster" TEXT NOT NULL,
    "hausverwaltungId" TEXT,
    "wohnobjektId" TEXT,
    "wohnungId" TEXT,
    "mietverhaeltnisId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmailRegel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Email" (
    "id" TEXT NOT NULL,
    "gmailId" TEXT NOT NULL,
    "threadId" TEXT NOT NULL,
    "von" TEXT NOT NULL,
    "an" TEXT NOT NULL,
    "betreff" TEXT NOT NULL,
    "datum" TIMESTAMP(3) NOT NULL,
    "text" TEXT NOT NULL,
    "wohnobjektId" TEXT,
    "wohnungId" TEXT,
    "mietverhaeltnisId" TEXT,
    "abrechnungId" TEXT,
    "hausverwaltungId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Email_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "Account_userId_idx" ON "Account"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Session_sessionToken_key" ON "Session"("sessionToken");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Einladung_email_key" ON "Einladung"("email");

-- CreateIndex
CREATE UNIQUE INDEX "ApiKey_praefix_key" ON "ApiKey"("praefix");

-- CreateIndex
CREATE UNIQUE INDEX "ApiKey_hash_key" ON "ApiKey"("hash");

-- CreateIndex
CREATE INDEX "ApiKey_nutzerId_idx" ON "ApiKey"("nutzerId");

-- CreateIndex
CREATE INDEX "AuditLog_zeitpunkt_idx" ON "AuditLog"("zeitpunkt");

-- CreateIndex
CREATE INDEX "AuditLog_objektArt_objektId_idx" ON "AuditLog"("objektArt", "objektId");

-- CreateIndex
CREATE INDEX "AuditLog_nutzerId_idx" ON "AuditLog"("nutzerId");

-- CreateIndex
CREATE INDEX "Job_status_naechsterVersuchAm_idx" ON "Job"("status", "naechsterVersuchAm");

-- CreateIndex
CREATE INDEX "Hausverwaltung_name_idx" ON "Hausverwaltung"("name");

-- CreateIndex
CREATE INDEX "Hausverwaltung_email_idx" ON "Hausverwaltung"("email");

-- CreateIndex
CREATE INDEX "Wohnobjekt_hausverwaltungId_idx" ON "Wohnobjekt"("hausverwaltungId");

-- CreateIndex
CREATE INDEX "Wohnobjekt_name_idx" ON "Wohnobjekt"("name");

-- CreateIndex
CREATE INDEX "Wohnung_wohnobjektId_idx" ON "Wohnung"("wohnobjektId");

-- CreateIndex
CREATE UNIQUE INDEX "Wohnung_wohnobjektId_bezeichnung_key" ON "Wohnung"("wohnobjektId", "bezeichnung");

-- CreateIndex
CREATE INDEX "Mietverhaeltnis_wohnungId_beginn_idx" ON "Mietverhaeltnis"("wohnungId", "beginn");

-- CreateIndex
CREATE INDEX "Mietverhaeltnis_ende_idx" ON "Mietverhaeltnis"("ende");

-- CreateIndex
CREATE INDEX "Mieter_mietverhaeltnisId_idx" ON "Mieter"("mietverhaeltnisId");

-- CreateIndex
CREATE INDEX "Mieter_email_idx" ON "Mieter"("email");

-- CreateIndex
CREATE INDEX "Abrechnung_wohnungId_jahr_idx" ON "Abrechnung"("wohnungId", "jahr");

-- CreateIndex
CREATE INDEX "Abrechnung_mietverhaeltnisId_idx" ON "Abrechnung"("mietverhaeltnisId");

-- CreateIndex
CREATE INDEX "Abrechnung_grundlageId_idx" ON "Abrechnung"("grundlageId");

-- CreateIndex
CREATE INDEX "Abrechnung_status_idx" ON "Abrechnung"("status");

-- CreateIndex
CREATE INDEX "Abrechnung_jahr_idx" ON "Abrechnung"("jahr");

-- CreateIndex
CREATE UNIQUE INDEX "Abrechnung_hausgeld_wohnung_jahr_key" ON "Abrechnung"("wohnungId", "jahr") WHERE (art = 'HAUSGELD');

-- CreateIndex
CREATE UNIQUE INDEX "Abrechnung_nebenkosten_mietverhaeltnis_jahr_key" ON "Abrechnung"("mietverhaeltnisId", "jahr") WHERE (art = 'NEBENKOSTEN');

-- CreateIndex
CREATE INDEX "Abrechnungsposten_abrechnungId_reihenfolge_idx" ON "Abrechnungsposten"("abrechnungId", "reihenfolge");

-- CreateIndex
CREATE INDEX "Dokument_wohnobjektId_idx" ON "Dokument"("wohnobjektId");

-- CreateIndex
CREATE INDEX "Dokument_wohnungId_idx" ON "Dokument"("wohnungId");

-- CreateIndex
CREATE INDEX "Dokument_mietverhaeltnisId_idx" ON "Dokument"("mietverhaeltnisId");

-- CreateIndex
CREATE INDEX "Dokument_abrechnungId_idx" ON "Dokument"("abrechnungId");

-- CreateIndex
CREATE INDEX "Dokument_emailId_idx" ON "Dokument"("emailId");

-- CreateIndex
CREATE INDEX "Dokument_sha256_idx" ON "Dokument"("sha256");

-- CreateIndex
CREATE INDEX "Dokument_kategorie_idx" ON "Dokument"("kategorie");

-- CreateIndex
CREATE INDEX "Dokument_kiStatus_idx" ON "Dokument"("kiStatus");

-- CreateIndex
CREATE UNIQUE INDEX "GmailVerbindung_nutzerId_key" ON "GmailVerbindung"("nutzerId");

-- CreateIndex
CREATE UNIQUE INDEX "EmailRegel_muster_key" ON "EmailRegel"("muster");

-- CreateIndex
CREATE INDEX "EmailRegel_hausverwaltungId_idx" ON "EmailRegel"("hausverwaltungId");

-- CreateIndex
CREATE INDEX "EmailRegel_wohnobjektId_idx" ON "EmailRegel"("wohnobjektId");

-- CreateIndex
CREATE INDEX "EmailRegel_wohnungId_idx" ON "EmailRegel"("wohnungId");

-- CreateIndex
CREATE INDEX "EmailRegel_mietverhaeltnisId_idx" ON "EmailRegel"("mietverhaeltnisId");

-- CreateIndex
CREATE UNIQUE INDEX "Email_gmailId_key" ON "Email"("gmailId");

-- CreateIndex
CREATE INDEX "Email_datum_idx" ON "Email"("datum");

-- CreateIndex
CREATE INDEX "Email_threadId_idx" ON "Email"("threadId");

-- CreateIndex
CREATE INDEX "Email_wohnobjektId_idx" ON "Email"("wohnobjektId");

-- CreateIndex
CREATE INDEX "Email_wohnungId_idx" ON "Email"("wohnungId");

-- CreateIndex
CREATE INDEX "Email_mietverhaeltnisId_idx" ON "Email"("mietverhaeltnisId");

-- CreateIndex
CREATE INDEX "Email_abrechnungId_idx" ON "Email"("abrechnungId");

-- CreateIndex
CREATE INDEX "Email_hausverwaltungId_idx" ON "Email"("hausverwaltungId");

-- AddForeignKey
ALTER TABLE "Account" ADD CONSTRAINT "Account_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApiKey" ADD CONSTRAINT "ApiKey_nutzerId_fkey" FOREIGN KEY ("nutzerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Wohnobjekt" ADD CONSTRAINT "Wohnobjekt_hausverwaltungId_fkey" FOREIGN KEY ("hausverwaltungId") REFERENCES "Hausverwaltung"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Wohnung" ADD CONSTRAINT "Wohnung_wohnobjektId_fkey" FOREIGN KEY ("wohnobjektId") REFERENCES "Wohnobjekt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mietverhaeltnis" ADD CONSTRAINT "Mietverhaeltnis_wohnungId_fkey" FOREIGN KEY ("wohnungId") REFERENCES "Wohnung"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Mieter" ADD CONSTRAINT "Mieter_mietverhaeltnisId_fkey" FOREIGN KEY ("mietverhaeltnisId") REFERENCES "Mietverhaeltnis"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Abrechnung" ADD CONSTRAINT "Abrechnung_wohnungId_fkey" FOREIGN KEY ("wohnungId") REFERENCES "Wohnung"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Abrechnung" ADD CONSTRAINT "Abrechnung_mietverhaeltnisId_fkey" FOREIGN KEY ("mietverhaeltnisId") REFERENCES "Mietverhaeltnis"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Abrechnung" ADD CONSTRAINT "Abrechnung_grundlageId_fkey" FOREIGN KEY ("grundlageId") REFERENCES "Abrechnung"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Abrechnungsposten" ADD CONSTRAINT "Abrechnungsposten_abrechnungId_fkey" FOREIGN KEY ("abrechnungId") REFERENCES "Abrechnung"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dokument" ADD CONSTRAINT "Dokument_wohnobjektId_fkey" FOREIGN KEY ("wohnobjektId") REFERENCES "Wohnobjekt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dokument" ADD CONSTRAINT "Dokument_wohnungId_fkey" FOREIGN KEY ("wohnungId") REFERENCES "Wohnung"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dokument" ADD CONSTRAINT "Dokument_mietverhaeltnisId_fkey" FOREIGN KEY ("mietverhaeltnisId") REFERENCES "Mietverhaeltnis"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dokument" ADD CONSTRAINT "Dokument_abrechnungId_fkey" FOREIGN KEY ("abrechnungId") REFERENCES "Abrechnung"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dokument" ADD CONSTRAINT "Dokument_emailId_fkey" FOREIGN KEY ("emailId") REFERENCES "Email"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GmailVerbindung" ADD CONSTRAINT "GmailVerbindung_nutzerId_fkey" FOREIGN KEY ("nutzerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailRegel" ADD CONSTRAINT "EmailRegel_hausverwaltungId_fkey" FOREIGN KEY ("hausverwaltungId") REFERENCES "Hausverwaltung"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailRegel" ADD CONSTRAINT "EmailRegel_wohnobjektId_fkey" FOREIGN KEY ("wohnobjektId") REFERENCES "Wohnobjekt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailRegel" ADD CONSTRAINT "EmailRegel_wohnungId_fkey" FOREIGN KEY ("wohnungId") REFERENCES "Wohnung"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailRegel" ADD CONSTRAINT "EmailRegel_mietverhaeltnisId_fkey" FOREIGN KEY ("mietverhaeltnisId") REFERENCES "Mietverhaeltnis"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Email" ADD CONSTRAINT "Email_wohnobjektId_fkey" FOREIGN KEY ("wohnobjektId") REFERENCES "Wohnobjekt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Email" ADD CONSTRAINT "Email_wohnungId_fkey" FOREIGN KEY ("wohnungId") REFERENCES "Wohnung"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Email" ADD CONSTRAINT "Email_mietverhaeltnisId_fkey" FOREIGN KEY ("mietverhaeltnisId") REFERENCES "Mietverhaeltnis"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Email" ADD CONSTRAINT "Email_abrechnungId_fkey" FOREIGN KEY ("abrechnungId") REFERENCES "Abrechnung"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Email" ADD CONSTRAINT "Email_hausverwaltungId_fkey" FOREIGN KEY ("hausverwaltungId") REFERENCES "Hausverwaltung"("id") ON DELETE SET NULL ON UPDATE CASCADE;
