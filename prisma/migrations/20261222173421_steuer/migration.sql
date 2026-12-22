-- AlterTable
ALTER TABLE "Abrechnung" ADD COLUMN     "ruecklageEntnahmeCent" INTEGER,
ADD COLUMN     "ruecklageStandCent" INTEGER,
ADD COLUMN     "ruecklageZufuehrungCent" INTEGER;

-- AlterTable
ALTER TABLE "Buchung" ADD COLUMN     "restAnsetzenJahr" INTEGER,
ADD COLUMN     "verteilungJahre" INTEGER;

-- CreateTable
CREATE TABLE "Abschreibung" (
    "id" TEXT NOT NULL,
    "wohnobjektId" TEXT,
    "wohnungId" TEXT,
    "bezeichnung" TEXT NOT NULL,
    "bemessungCent" INTEGER NOT NULL,
    "satzBp" INTEGER NOT NULL,
    "beginn" DATE NOT NULL,
    "ende" DATE,
    "notiz" TEXT,
    "szenarioId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Abschreibung_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Ruecklagenplan" (
    "id" TEXT NOT NULL,
    "wohnungId" TEXT NOT NULL,
    "jahr" INTEGER NOT NULL,
    "zufuehrungCent" INTEGER NOT NULL,
    "notiz" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Ruecklagenplan_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Abschreibung_wohnobjektId_idx" ON "Abschreibung"("wohnobjektId");

-- CreateIndex
CREATE INDEX "Abschreibung_wohnungId_idx" ON "Abschreibung"("wohnungId");

-- CreateIndex
CREATE UNIQUE INDEX "Ruecklagenplan_wohnungId_jahr_key" ON "Ruecklagenplan"("wohnungId", "jahr");

-- AddForeignKey
ALTER TABLE "Abschreibung" ADD CONSTRAINT "Abschreibung_wohnobjektId_fkey" FOREIGN KEY ("wohnobjektId") REFERENCES "Wohnobjekt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Abschreibung" ADD CONSTRAINT "Abschreibung_wohnungId_fkey" FOREIGN KEY ("wohnungId") REFERENCES "Wohnung"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ruecklagenplan" ADD CONSTRAINT "Ruecklagenplan_wohnungId_fkey" FOREIGN KEY ("wohnungId") REFERENCES "Wohnung"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Paket „steuer“: Bedingungen (stehen nicht im Prisma-Schema)
ALTER TABLE "Abrechnung" ADD CONSTRAINT "Abrechnung_ruecklage_nur_hausgeld" CHECK (
  ("ruecklageZufuehrungCent" IS NULL AND "ruecklageEntnahmeCent" IS NULL AND "ruecklageStandCent" IS NULL) OR "art" = 'HAUSGELD'
);
ALTER TABLE "Abrechnung" ADD CONSTRAINT "Abrechnung_ruecklage_nicht_negativ" CHECK (
  ("ruecklageZufuehrungCent" IS NULL OR "ruecklageZufuehrungCent" >= 0) AND ("ruecklageEntnahmeCent" IS NULL OR "ruecklageEntnahmeCent" >= 0)
);
ALTER TABLE "Buchung" ADD CONSTRAINT "Buchung_verteilung_nur_instandhaltung" CHECK (
  "verteilungJahre" IS NULL OR ("verteilungJahre" BETWEEN 2 AND 5 AND "art" = 'AUSGABE' AND "kategorie" = 'INSTANDHALTUNG')
);
ALTER TABLE "Buchung" ADD CONSTRAINT "Buchung_rest_nur_mit_verteilung" CHECK (
  "restAnsetzenJahr" IS NULL OR ("verteilungJahre" IS NOT NULL AND "restAnsetzenJahr" > EXTRACT(YEAR FROM "datum") AND "restAnsetzenJahr" < EXTRACT(YEAR FROM "datum") + "verteilungJahre")
);
ALTER TABLE "Abschreibung" ADD CONSTRAINT "Abschreibung_genau_ein_ort" CHECK (num_nonnulls("wohnobjektId", "wohnungId") = 1);
ALTER TABLE "Abschreibung" ADD CONSTRAINT "Abschreibung_werte" CHECK (
  "bemessungCent" > 0 AND "satzBp" > 0 AND "satzBp" <= 10000 AND ("ende" IS NULL OR "ende" >= "beginn")
);
ALTER TABLE "Ruecklagenplan" ADD CONSTRAINT "Ruecklagenplan_nicht_negativ" CHECK ("zufuehrungCent" >= 0);
