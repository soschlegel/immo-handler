-- Paket „bedingungen“: Vertragsbedingungen an der Neuvermietung, Umlageschlüssel je Kostenart am Wohnobjekt (rein ergänzend).
ALTER TABLE "Neuvermietung" ADD COLUMN "vertragsbedingungen" JSONB;

ALTER TABLE "Wohnobjekt" ADD COLUMN "umlageVorgabe" JSONB;
