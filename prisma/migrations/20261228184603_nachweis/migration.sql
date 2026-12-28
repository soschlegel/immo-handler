-- Paket „nachweis“: Nachweise ohne Einladungslink. Leer = von der Verwaltung hochgeladen (Bescheid der Kostenübernahme).
-- Rein erweiternd: Bestehende Zeilen bleiben unverändert, nichts wird gelöscht.
ALTER TABLE "InteressentUnterlage" ALTER COLUMN "linkId" DROP NOT NULL;
