-- AlterTable
ALTER TABLE "Buchung" ADD COLUMN     "lohnanteilCent" INTEGER,
ADD COLUMN     "steuerermaessigung" "Steuerermaessigung";

-- § 35a EStG an Buchungen: nur bei Ausgaben; Lohnanteil nur mit Kennzeichen, nicht negativ und höchstens der Betrag
ALTER TABLE "Buchung" ADD CONSTRAINT "Buchung_steuerermaessigung_ausgabe" CHECK ("steuerermaessigung" IS NULL OR "art" = 'AUSGABE');
ALTER TABLE "Buchung" ADD CONSTRAINT "Buchung_lohnanteil" CHECK ("lohnanteilCent" IS NULL OR ("lohnanteilCent" >= 0 AND "lohnanteilCent" <= "betragCent" AND "steuerermaessigung" IS NOT NULL));
