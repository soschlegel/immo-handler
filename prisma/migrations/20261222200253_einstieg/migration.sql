-- CreateTable
CREATE TABLE "EinrichtungAusblendung" (
    "id" TEXT NOT NULL,
    "nutzerId" TEXT NOT NULL,
    "schluessel" TEXT NOT NULL,
    "funde" JSONB,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EinrichtungAusblendung_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "EinrichtungAusblendung_nutzerId_schluessel_key" ON "EinrichtungAusblendung"("nutzerId", "schluessel");

-- AddForeignKey
ALTER TABLE "EinrichtungAusblendung" ADD CONSTRAINT "EinrichtungAusblendung_nutzerId_fkey" FOREIGN KEY ("nutzerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
