-- CreateEnum
CREATE TYPE "NeuvermietungAbschluss" AS ENUM ('VERMIETET', 'ABGEBROCHEN');

-- CreateEnum
CREATE TYPE "TiereErlaubt" AS ENUM ('JA', 'NEIN', 'ABSPRACHE');

-- CreateEnum
CREATE TYPE "EinkommensFrage" AS ENUM ('SCHWELLE', 'BETRAG');

-- CreateEnum
CREATE TYPE "InteressentSchreibenArt" AS ENUM ('MIETANGEBOT', 'VERTRAGSENTWURF');

-- AlterTable
ALTER TABLE "Interessent" ADD COLUMN     "amtZahlt" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "neuvermietungId" TEXT;

-- AlterTable
ALTER TABLE "InteressentLink" ADD COLUMN     "neuvermietungId" TEXT;

-- CreateTable
CREATE TABLE "Neuvermietung" (
    "id" TEXT NOT NULL,
    "wohnungId" TEXT NOT NULL,
    "begonnenAm" DATE NOT NULL,
    "abgeschlossenAm" DATE,
    "abschluss" "NeuvermietungAbschluss",
    "mietverhaeltnisId" TEXT,
    "kaltmieteCent" INTEGER,
    "kalteNebenkostenCent" INTEGER,
    "heizkostenCent" INTEGER,
    "haushaltsstromCent" INTEGER,
    "aufteilungPruefen" BOOLEAN NOT NULL DEFAULT false,
    "kautionCent" INTEGER,
    "freiAb" DATE,
    "tiere" "TiereErlaubt",
    "linkAnschrift" BOOLEAN NOT NULL DEFAULT true,
    "linkZimmer" BOOLEAN NOT NULL DEFAULT true,
    "linkFlaeche" BOOLEAN NOT NULL DEFAULT true,
    "einkommensFrage" "EinkommensFrage" NOT NULL DEFAULT 'SCHWELLE',
    "schwelleCent" INTEGER,
    "notiz" TEXT,
    "anfragen" INTEGER NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Neuvermietung_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InteressentSchreiben" (
    "id" TEXT NOT NULL,
    "interessentId" TEXT NOT NULL,
    "art" "InteressentSchreibenArt" NOT NULL,
    "dateiname" TEXT NOT NULL,
    "groesse" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "gueltigBis" DATE,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InteressentSchreiben_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Neuvermietung_wohnungId_begonnenAm_idx" ON "Neuvermietung"("wohnungId", "begonnenAm");

-- CreateIndex
CREATE INDEX "Neuvermietung_mietverhaeltnisId_idx" ON "Neuvermietung"("mietverhaeltnisId");

-- CreateIndex
CREATE UNIQUE INDEX "Neuvermietung_offen_je_einheit_key" ON "Neuvermietung"("wohnungId") WHERE ("abgeschlossenAm" IS NULL);

-- CreateIndex
CREATE INDEX "InteressentSchreiben_interessentId_idx" ON "InteressentSchreiben"("interessentId");

-- CreateIndex
CREATE INDEX "InteressentSchreiben_sha256_idx" ON "InteressentSchreiben"("sha256");

-- CreateIndex
CREATE INDEX "Interessent_neuvermietungId_stand_idx" ON "Interessent"("neuvermietungId", "stand");

-- CreateIndex
CREATE INDEX "InteressentLink_neuvermietungId_idx" ON "InteressentLink"("neuvermietungId");

-- AddForeignKey
ALTER TABLE "Neuvermietung" ADD CONSTRAINT "Neuvermietung_wohnungId_fkey" FOREIGN KEY ("wohnungId") REFERENCES "Wohnung"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Neuvermietung" ADD CONSTRAINT "Neuvermietung_mietverhaeltnisId_fkey" FOREIGN KEY ("mietverhaeltnisId") REFERENCES "Mietverhaeltnis"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InteressentSchreiben" ADD CONSTRAINT "InteressentSchreiben_interessentId_fkey" FOREIGN KEY ("interessentId") REFERENCES "Interessent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Interessent" ADD CONSTRAINT "Interessent_neuvermietungId_fkey" FOREIGN KEY ("neuvermietungId") REFERENCES "Neuvermietung"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InteressentLink" ADD CONSTRAINT "InteressentLink_neuvermietungId_fkey" FOREIGN KEY ("neuvermietungId") REFERENCES "Neuvermietung"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CHECK-Bedingungen (stehen nicht im Prisma-Schema)
ALTER TABLE "Neuvermietung" ADD CONSTRAINT "Neuvermietung_abschluss_check" CHECK (("abgeschlossenAm" IS NULL) = ("abschluss" IS NULL));
ALTER TABLE "Neuvermietung" ADD CONSTRAINT "Neuvermietung_mietverhaeltnis_check" CHECK ("mietverhaeltnisId" IS NULL OR "abschluss" = 'VERMIETET');
ALTER TABLE "Neuvermietung" ADD CONSTRAINT "Neuvermietung_betraege_check" CHECK (
  COALESCE("kaltmieteCent", 0) >= 0 AND COALESCE("kalteNebenkostenCent", 0) >= 0 AND COALESCE("heizkostenCent", 0) >= 0 AND COALESCE("haushaltsstromCent", 0) >= 0 AND COALESCE("kautionCent", 0) >= 0 AND COALESCE("schwelleCent", 0) >= 0
);

-- ÜBERFÜHRUNG DER ALTDATEN (der Test src/server/neuvermietung/ueberfuehrung.db.test.ts führt alles ab dieser Zeile aus)
-- Je Einheit mit mindestens einem Interessenten oder einem gültigen Link genau eine Neuvermietung; frühere Runden lassen sich aus den
-- Daten nicht sicher trennen und kommen mit hinein.
-- Offen: wenn ein Interessent offen ist oder der offene Link der Einheit noch gilt (geht vor „vermietet“, damit nichts gesperrt wird,
-- woran noch jemand arbeitet). Sonst „vermietet“, wenn jemand den Stand VERTRAG hat (Verweis auf das jüngste Mietverhältnis), sonst
-- „abgebrochen“.
-- Angebot: je Wert zuerst das Exposé der Einheit, sonst der jüngste Link, der eine Kaltmiete nennt. Der bisherige Nebenkostenwert wird zu
-- den kalten Nebenkosten, mit Vermerk zum Prüfen der Aufteilung.
INSERT INTO "Neuvermietung" (
  "id", "wohnungId", "begonnenAm", "abgeschlossenAm", "abschluss", "mietverhaeltnisId",
  "kaltmieteCent", "kalteNebenkostenCent", "aufteilungPruefen", "kautionCent", "freiAb", "tiere",
  "linkAnschrift", "linkZimmer", "linkFlaeche", "einkommensFrage", "schwelleCent", "anfragen", "geaendertAm"
)
SELECT
  'nv' || replace(gen_random_uuid()::text, '-', ''),
  e."wohnungId",
  e."begonnenAm",
  CASE WHEN e."offen" THEN NULL ELSE GREATEST(e."letzterStand", e."begonnenAm") END,
  CASE WHEN e."offen" THEN NULL WHEN e."hatVertrag" THEN 'VERMIETET' ELSE 'ABGEBROCHEN' END::"NeuvermietungAbschluss",
  CASE WHEN e."offen" THEN NULL ELSE mv."mietverhaeltnisId" END,
  COALESCE(x."kaltmieteCent", betrag."kaltmieteCent"),
  COALESCE(x."nebenkostenCent", betrag."nebenkostenCent"),
  COALESCE(x."nebenkostenCent", betrag."nebenkostenCent") IS NOT NULL,
  x."kautionCent",
  x."freiAb",
  CASE WHEN auskunft."einstellungen" ->> 'haustiereFragen' = 'false' THEN 'JA'::"TiereErlaubt" END,
  COALESCE(auskunft."einstellungen" ->> 'anschrift' = 'true', true),
  COALESCE(jungster."einstellungen" ->> 'zimmer' = 'true', true),
  COALESCE(jungster."einstellungen" ->> 'flaeche' = 'true', true),
  CASE WHEN auskunft."einstellungen" ->> 'einkommenArt' = 'BETRAG' THEN 'BETRAG' ELSE 'SCHWELLE' END::"EinkommensFrage",
  CASE WHEN jsonb_typeof(auskunft."einstellungen" -> 'schwelleCent') = 'number' THEN (auskunft."einstellungen" ->> 'schwelleCent')::integer END,
  e."anfragen",
  CURRENT_TIMESTAMP
FROM (
  SELECT
    w."id" AS "wohnungId",
    (SELECT (MIN(t."am") AT TIME ZONE 'UTC' AT TIME ZONE 'Europe/Berlin')::date FROM (
      SELECT i."erstelltAm" AS "am" FROM "Interessent" i WHERE i."wohnungId" = w."id"
      UNION ALL SELECT l."erstelltAm" FROM "InteressentLink" l WHERE l."wohnungId" = w."id"
    ) t) AS "begonnenAm",
    (SELECT MAX(i."standSeit") FROM "Interessent" i WHERE i."wohnungId" = w."id") AS "letzterStand",
    (SELECT COUNT(*)::integer FROM "Interessent" i WHERE i."wohnungId" = w."id") AS "anfragen",
    EXISTS (SELECT 1 FROM "Interessent" i WHERE i."wohnungId" = w."id" AND i."stand" = 'VERTRAG') AS "hatVertrag",
    EXISTS (SELECT 1 FROM "Interessent" i WHERE i."wohnungId" = w."id" AND i."stand" NOT IN ('VERTRAG', 'ABGESAGT', 'ZURUECKGEZOGEN'))
      OR EXISTS (SELECT 1 FROM "InteressentLink" l WHERE l."wohnungId" = w."id" AND l."interessentId" IS NULL AND l."widerrufenAm" IS NULL AND l."laeuftAbAm" > (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')) AS "offen"
  FROM "Wohnung" w
  WHERE EXISTS (SELECT 1 FROM "Interessent" i WHERE i."wohnungId" = w."id")
    OR EXISTS (SELECT 1 FROM "InteressentLink" l WHERE l."wohnungId" = w."id" AND l."widerrufenAm" IS NULL AND l."laeuftAbAm" > (CURRENT_TIMESTAMP AT TIME ZONE 'UTC'))
) e
LEFT JOIN "Expose" x ON x."wohnungId" = e."wohnungId"
LEFT JOIN LATERAL (
  SELECT i."mietverhaeltnisId" FROM "Interessent" i
  WHERE i."wohnungId" = e."wohnungId" AND i."stand" = 'VERTRAG' AND i."mietverhaeltnisId" IS NOT NULL
  ORDER BY i."standSeit" DESC, i."id" LIMIT 1
) mv ON true
LEFT JOIN LATERAL (
  SELECT
    (l."einstellungen" ->> 'kaltmieteCent')::integer AS "kaltmieteCent",
    CASE WHEN jsonb_typeof(l."einstellungen" -> 'nebenkostenCent') = 'number' THEN (l."einstellungen" ->> 'nebenkostenCent')::integer END AS "nebenkostenCent"
  FROM "InteressentLink" l
  WHERE l."wohnungId" = e."wohnungId" AND jsonb_typeof(l."einstellungen" -> 'kaltmieteCent') = 'number'
  ORDER BY l."erstelltAm" DESC, l."id" LIMIT 1
) betrag ON true
LEFT JOIN LATERAL (
  SELECT l."einstellungen" FROM "InteressentLink" l
  WHERE l."wohnungId" = e."wohnungId" AND l."phase" = 'ANMIETUNG' AND l."einstellungen" ? 'einkommenArt'
  ORDER BY l."erstelltAm" DESC, l."id" LIMIT 1
) auskunft ON true
LEFT JOIN LATERAL (
  SELECT l."einstellungen" FROM "InteressentLink" l
  WHERE l."wohnungId" = e."wohnungId" AND l."einstellungen" ? 'zimmer'
  ORDER BY l."erstelltAm" DESC, l."id" LIMIT 1
) jungster ON true;

UPDATE "Interessent" i SET "neuvermietungId" = n."id" FROM "Neuvermietung" n WHERE n."wohnungId" = i."wohnungId" AND i."neuvermietungId" IS NULL;
UPDATE "InteressentLink" l SET "neuvermietungId" = n."id" FROM "Neuvermietung" n WHERE n."wohnungId" = l."wohnungId" AND l."neuvermietungId" IS NULL;
