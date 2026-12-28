-- Paket „schluessel“: Schlüssel der Einheit ([{ art, anzahl }]); vorhandene Einheiten beginnen mit leerer Liste.
-- AlterTable
ALTER TABLE "Wohnung" ADD COLUMN     "schluessel" JSONB NOT NULL DEFAULT '[]';
