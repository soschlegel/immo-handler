-- Paket „wissen“: eigene Notizen im Bereich „Wissen“. Rein ergänzend.
-- (Zwei DROP INDEX, die Prisma für Teil-Indizes an "Vertragsunterschrift" vorschlug, sind von Hand entfernt.)

-- CreateTable
CREATE TABLE "WissenNotiz" (
    "id" TEXT NOT NULL,
    "artikelId" TEXT,
    "titel" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "pruefenAm" DATE,
    "erstelltVonId" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "geaendertAm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WissenNotiz_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WissenNotiz_artikelId_idx" ON "WissenNotiz"("artikelId");

-- CreateIndex
CREATE INDEX "WissenNotiz_erstelltVonId_idx" ON "WissenNotiz"("erstelltVonId");

-- AddForeignKey
ALTER TABLE "WissenNotiz" ADD CONSTRAINT "WissenNotiz_erstelltVonId_fkey" FOREIGN KEY ("erstelltVonId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
