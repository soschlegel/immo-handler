-- AlterTable
ALTER TABLE "Uebergabeprotokoll" ADD COLUMN     "papierUnterschriftAm" DATE,
ADD COLUMN     "papierUnterschriftDokumentId" TEXT,
ADD COLUMN     "papierUnterschriftHinweis" TEXT;

-- Abschluss ohne gezeichnete Unterschriften, wenn sie auf Papier vorliegen (Hinweis gesetzt). Die Bedingung wird nur
-- gelockert: Jede bisher gültige Zeile bleibt gültig.
ALTER TABLE "Uebergabeprotokoll" DROP CONSTRAINT "Uebergabeprotokoll_abschluss_vollstaendig";
ALTER TABLE "Uebergabeprotokoll" ADD CONSTRAINT "Uebergabeprotokoll_abschluss_vollstaendig" CHECK ("status" <> 'ABGESCHLOSSEN' OR ("abgeschlossenAm" IS NOT NULL AND (("unterschriftVermieterSha" IS NOT NULL AND "unterschriftMieterSha" IS NOT NULL) OR "papierUnterschriftHinweis" IS NOT NULL)));
