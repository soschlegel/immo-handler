-- CreateTable
CREATE TABLE "EingangsDatei" (
    "id" TEXT NOT NULL,
    "nutzerId" TEXT NOT NULL,
    "dateiname" TEXT NOT NULL,
    "mimeTyp" TEXT NOT NULL,
    "groesse" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "titel" TEXT,
    "text" TEXT,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EingangsDatei_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EingangsDatei_nutzerId_erstelltAm_idx" ON "EingangsDatei"("nutzerId", "erstelltAm");

-- CreateIndex
CREATE INDEX "EingangsDatei_sha256_idx" ON "EingangsDatei"("sha256");

-- CreateIndex
CREATE INDEX "EingangsDatei_erstelltAm_idx" ON "EingangsDatei"("erstelltAm");

-- AddForeignKey
ALTER TABLE "EingangsDatei" ADD CONSTRAINT "EingangsDatei_nutzerId_fkey" FOREIGN KEY ("nutzerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
