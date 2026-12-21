-- CreateTable
CREATE TABLE "Eigentuemer" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "anschrift" TEXT NOT NULL,
    "vertretenDurch" TEXT,
    "email" TEXT,
    "telefon" TEXT,
    "iban" TEXT,
    "kontoinhaber" TEXT,
    "bank" TEXT,
    "steuerIdVerschluesselt" TEXT,
    "notiz" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Eigentuemer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Eigentumsanteil" (
    "id" TEXT NOT NULL,
    "eigentuemerId" TEXT NOT NULL,
    "wohnobjektId" TEXT,
    "wohnungId" TEXT,
    "anteilProzent" DECIMAL(5,2) NOT NULL,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Eigentumsanteil_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Eigentuemer_name_idx" ON "Eigentuemer"("name");

-- CreateIndex
CREATE INDEX "Eigentumsanteil_wohnobjektId_idx" ON "Eigentumsanteil"("wohnobjektId");

-- CreateIndex
CREATE INDEX "Eigentumsanteil_wohnungId_idx" ON "Eigentumsanteil"("wohnungId");

-- CreateIndex
CREATE UNIQUE INDEX "Eigentumsanteil_eigentuemerId_wohnobjektId_key" ON "Eigentumsanteil"("eigentuemerId", "wohnobjektId");

-- CreateIndex
CREATE UNIQUE INDEX "Eigentumsanteil_eigentuemerId_wohnungId_key" ON "Eigentumsanteil"("eigentuemerId", "wohnungId");

-- AddForeignKey
ALTER TABLE "Eigentumsanteil" ADD CONSTRAINT "Eigentumsanteil_eigentuemerId_fkey" FOREIGN KEY ("eigentuemerId") REFERENCES "Eigentuemer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Eigentumsanteil" ADD CONSTRAINT "Eigentumsanteil_wohnobjektId_fkey" FOREIGN KEY ("wohnobjektId") REFERENCES "Wohnobjekt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Eigentumsanteil" ADD CONSTRAINT "Eigentumsanteil_wohnungId_fkey" FOREIGN KEY ("wohnungId") REFERENCES "Wohnung"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Genau ein Ort je Anteil (Wohnobjekt oder Einheit); Anteil größer 0 und höchstens 100
ALTER TABLE "Eigentumsanteil" ADD CONSTRAINT "Eigentumsanteil_genau_ein_ort" CHECK (num_nonnulls("wohnobjektId", "wohnungId") = 1);
ALTER TABLE "Eigentumsanteil" ADD CONSTRAINT "Eigentumsanteil_anteil_bereich" CHECK ("anteilProzent" > 0 AND "anteilProzent" <= 100);

-- Bestand übernehmen (mehrfach ausführbar: feste Ids, ON CONFLICT DO NOTHING, nur Objekte ohne Anteile):
-- 1. Jede abweichende Vermieter-Angabe eines Wohnobjekts wird ein Eigentümer mit 100 % an diesem Objekt.
INSERT INTO "Eigentuemer" ("id", "name", "anschrift", "vertretenDurch", "email", "telefon", "iban", "kontoinhaber", "bank", "geaendertAm")
SELECT 'vermieter-' || v."id", v."name", v."anschrift", v."vertretenDurch", v."email", v."telefon", v."iban", v."kontoinhaber", v."bank", CURRENT_TIMESTAMP
FROM "Vermieterangaben" v
WHERE v."wohnobjektId" IS NOT NULL
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "Eigentumsanteil" ("id", "eigentuemerId", "wohnobjektId", "anteilProzent")
SELECT 'vermieter-' || v."id", 'vermieter-' || v."id", v."wohnobjektId", 100
FROM "Vermieterangaben" v
WHERE v."wohnobjektId" IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM "Eigentumsanteil" a WHERE a."wohnobjektId" = v."wohnobjektId")
ON CONFLICT DO NOTHING;

-- 2. Die Angaben für alle Wohnobjekte (Betreiber) werden ein Eigentümer mit 100 % an allen Wohnobjekten ohne eigene
--    Angaben; der Datensatz selbst bleibt als Betreiber der Installation bestehen.
INSERT INTO "Eigentuemer" ("id", "name", "anschrift", "vertretenDurch", "email", "telefon", "iban", "kontoinhaber", "bank", "geaendertAm")
SELECT 'vermieter-' || v."id", v."name", v."anschrift", v."vertretenDurch", v."email", v."telefon", v."iban", v."kontoinhaber", v."bank", CURRENT_TIMESTAMP
FROM "Vermieterangaben" v
WHERE v."wohnobjektId" IS NULL
  AND EXISTS (
    SELECT 1 FROM "Wohnobjekt" w
    WHERE NOT EXISTS (SELECT 1 FROM "Vermieterangaben" x WHERE x."wohnobjektId" = w."id")
  )
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "Eigentumsanteil" ("id", "eigentuemerId", "wohnobjektId", "anteilProzent")
SELECT 'vermieter-' || v."id" || '-' || w."id", 'vermieter-' || v."id", w."id", 100
FROM "Vermieterangaben" v
CROSS JOIN "Wohnobjekt" w
WHERE v."wohnobjektId" IS NULL
  AND NOT EXISTS (SELECT 1 FROM "Vermieterangaben" x WHERE x."wohnobjektId" = w."id")
  AND NOT EXISTS (SELECT 1 FROM "Eigentumsanteil" a WHERE a."wohnobjektId" = w."id")
ON CONFLICT DO NOTHING;
