-- Nebenkosten-Vorauszahlungen der Mieter sind Einnahmen aus Vermietung (Umlagen); bis 0.2.41 legte die App sie in
-- der Vorgabe als „nicht steuerrelevant“ an, sie fehlten damit im Steuer-Report. Einmalig umstellen – außer an
-- Einheiten, die am Buchungsdatum selbst genutzt waren. Keine Schemaänderung; mehrfach ausführbar.
WITH geaendert AS (
  UPDATE "Buchung" b
  SET "steuerrelevant" = true, "version" = b."version" + 1, "geaendertAm" = CURRENT_TIMESTAMP
  WHERE b."kategorie" = 'NEBENKOSTEN_VORAUSZAHLUNG'
    AND b."art" = 'EINNAHME'
    AND b."steuerrelevant" = false
    AND NOT EXISTS (
      SELECT 1 FROM "Selbstnutzung" s
      WHERE s."wohnungId" = b."wohnungId" AND s."beginn" <= b."datum" AND (s."ende" IS NULL OR s."ende" >= b."datum")
    )
  RETURNING b."id"
)
INSERT INTO "AuditLog" ("id", "kanal", "aktion", "objektArt", "objektId", "details")
SELECT 'migration-vorauszahlung-steuerrelevant', 'SYSTEM', 'aendern', 'Buchung', 'alle',
       jsonb_build_object('grund', 'Nebenkosten-Vorauszahlungen sind steuerrelevant (Migration 0.2.42)', 'anzahl', (SELECT count(*) FROM geaendert))
WHERE EXISTS (SELECT 1 FROM geaendert)
ON CONFLICT ("id") DO NOTHING;
