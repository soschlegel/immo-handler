-- CreateEnum
CREATE TYPE "ZaehlerArt" AS ENUM ('STROM', 'GAS', 'WASSER_KALT', 'WASSER_WARM', 'WAERME', 'HEIZKOSTENVERTEILER', 'SONSTIGE');

-- CreateEnum
CREATE TYPE "ZaehlerstandQuelle" AS ENUM ('UEBERGABE', 'ABLESUNG', 'ABRECHNUNG', 'MANUELL');

-- CreateEnum
CREATE TYPE "UebergabeArt" AS ENUM ('EINZUG', 'AUSZUG');

-- CreateEnum
CREATE TYPE "UebergabeStatus" AS ENUM ('ENTWURF', 'ABGESCHLOSSEN');

-- CreateTable
CREATE TABLE "Zaehler" (
    "id" TEXT NOT NULL,
    "wohnungId" TEXT,
    "wohnobjektId" TEXT,
    "art" "ZaehlerArt" NOT NULL,
    "nummer" TEXT NOT NULL,
    "einheit" TEXT NOT NULL,
    "lage" TEXT,
    "eingebautAm" DATE,
    "ausgebautAm" DATE,
    "notiz" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Zaehler_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Zaehlerstand" (
    "id" TEXT NOT NULL,
    "zaehlerId" TEXT NOT NULL,
    "datum" DATE NOT NULL,
    "stand" DECIMAL(14,3) NOT NULL,
    "quelle" "ZaehlerstandQuelle" NOT NULL,
    "uebergabeprotokollId" TEXT,
    "notiz" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Zaehlerstand_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Uebergabeprotokoll" (
    "id" TEXT NOT NULL,
    "mietverhaeltnisId" TEXT NOT NULL,
    "art" "UebergabeArt" NOT NULL,
    "datum" DATE NOT NULL,
    "status" "UebergabeStatus" NOT NULL DEFAULT 'ENTWURF',
    "anwesende" TEXT,
    "schluessel" JSONB NOT NULL DEFAULT '[]',
    "raeume" JSONB NOT NULL DEFAULT '[]',
    "zaehlerangaben" JSONB NOT NULL DEFAULT '[]',
    "keineZaehler" BOOLEAN NOT NULL DEFAULT false,
    "bemerkungen" TEXT,
    "unterschriftVermieterSha" TEXT,
    "unterschriftVermieterName" TEXT,
    "unterschriftMieterSha" TEXT,
    "unterschriftMieterName" TEXT,
    "abgeschlossenAm" TIMESTAMP(3),
    "abgeschlossenVonId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Uebergabeprotokoll_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProtokollFoto" (
    "id" TEXT NOT NULL,
    "protokollId" TEXT NOT NULL,
    "raumIndex" INTEGER,
    "beschriftung" TEXT,
    "dateiname" TEXT NOT NULL,
    "mimeTyp" TEXT NOT NULL,
    "groesse" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "reihenfolge" INTEGER NOT NULL,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProtokollFoto_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Zaehler_wohnobjektId_idx" ON "Zaehler"("wohnobjektId");

-- CreateIndex
CREATE UNIQUE INDEX "Zaehler_wohnungId_art_nummer_key" ON "Zaehler"("wohnungId", "art", "nummer");

-- CreateIndex
CREATE UNIQUE INDEX "Zaehler_wohnobjektId_art_nummer_key" ON "Zaehler"("wohnobjektId", "art", "nummer");

-- CreateIndex
CREATE INDEX "Zaehlerstand_uebergabeprotokollId_idx" ON "Zaehlerstand"("uebergabeprotokollId");

-- CreateIndex
CREATE UNIQUE INDEX "Zaehlerstand_zaehlerId_datum_quelle_key" ON "Zaehlerstand"("zaehlerId", "datum", "quelle");

-- CreateIndex
CREATE INDEX "Uebergabeprotokoll_mietverhaeltnisId_idx" ON "Uebergabeprotokoll"("mietverhaeltnisId");

-- CreateIndex
CREATE INDEX "Uebergabeprotokoll_unterschriftVermieterSha_idx" ON "Uebergabeprotokoll"("unterschriftVermieterSha");

-- CreateIndex
CREATE INDEX "Uebergabeprotokoll_unterschriftMieterSha_idx" ON "Uebergabeprotokoll"("unterschriftMieterSha");

-- CreateIndex
CREATE UNIQUE INDEX "Uebergabeprotokoll_abgeschlossen_key" ON "Uebergabeprotokoll"("mietverhaeltnisId", "art") WHERE (status = 'ABGESCHLOSSEN');

-- CreateIndex
CREATE INDEX "ProtokollFoto_protokollId_reihenfolge_idx" ON "ProtokollFoto"("protokollId", "reihenfolge");

-- CreateIndex
CREATE INDEX "ProtokollFoto_sha256_idx" ON "ProtokollFoto"("sha256");

-- AddForeignKey
ALTER TABLE "Zaehler" ADD CONSTRAINT "Zaehler_wohnungId_fkey" FOREIGN KEY ("wohnungId") REFERENCES "Wohnung"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Zaehler" ADD CONSTRAINT "Zaehler_wohnobjektId_fkey" FOREIGN KEY ("wohnobjektId") REFERENCES "Wohnobjekt"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Zaehlerstand" ADD CONSTRAINT "Zaehlerstand_zaehlerId_fkey" FOREIGN KEY ("zaehlerId") REFERENCES "Zaehler"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Zaehlerstand" ADD CONSTRAINT "Zaehlerstand_uebergabeprotokollId_fkey" FOREIGN KEY ("uebergabeprotokollId") REFERENCES "Uebergabeprotokoll"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Uebergabeprotokoll" ADD CONSTRAINT "Uebergabeprotokoll_mietverhaeltnisId_fkey" FOREIGN KEY ("mietverhaeltnisId") REFERENCES "Mietverhaeltnis"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProtokollFoto" ADD CONSTRAINT "ProtokollFoto_protokollId_fkey" FOREIGN KEY ("protokollId") REFERENCES "Uebergabeprotokoll"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Zähler: genau ein Ort (Wohnung oder Wohnobjekt als Allgemeinzähler)
ALTER TABLE "Zaehler" ADD CONSTRAINT "Zaehler_genau_ein_ort" CHECK (num_nonnulls("wohnungId", "wohnobjektId") = 1);

-- Zählerstand: nicht negativ; Quelle UEBERGABE genau dann mit Protokoll
ALTER TABLE "Zaehlerstand" ADD CONSTRAINT "Zaehlerstand_stand_nicht_negativ" CHECK ("stand" >= 0);
ALTER TABLE "Zaehlerstand" ADD CONSTRAINT "Zaehlerstand_uebergabe_mit_protokoll" CHECK (("quelle" = 'UEBERGABE') = ("uebergabeprotokollId" IS NOT NULL));

-- Protokoll: abgeschlossen nur mit beiden Unterschriften und Zeitpunkt
ALTER TABLE "Uebergabeprotokoll" ADD CONSTRAINT "Uebergabeprotokoll_abschluss_vollstaendig" CHECK ("status" <> 'ABGESCHLOSSEN' OR ("abgeschlossenAm" IS NOT NULL AND "unterschriftVermieterSha" IS NOT NULL AND "unterschriftMieterSha" IS NOT NULL));
