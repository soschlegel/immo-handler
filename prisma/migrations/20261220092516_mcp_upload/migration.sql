-- CreateTable
CREATE TABLE "UploadAdresse" (
    "id" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "nutzerId" TEXT NOT NULL,
    "apiKeyId" TEXT NOT NULL,
    "dateiname" TEXT NOT NULL,
    "ziel" JSONB,
    "laeuftAbAm" TIMESTAMP(3) NOT NULL,
    "benutztAm" TIMESTAMP(3),
    "erstelltAm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UploadAdresse_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UploadAdresse_tokenHash_key" ON "UploadAdresse"("tokenHash");

-- CreateIndex
CREATE INDEX "UploadAdresse_nutzerId_laeuftAbAm_idx" ON "UploadAdresse"("nutzerId", "laeuftAbAm");

-- CreateIndex
CREATE INDEX "UploadAdresse_laeuftAbAm_idx" ON "UploadAdresse"("laeuftAbAm");

-- AddForeignKey
ALTER TABLE "UploadAdresse" ADD CONSTRAINT "UploadAdresse_nutzerId_fkey" FOREIGN KEY ("nutzerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UploadAdresse" ADD CONSTRAINT "UploadAdresse_apiKeyId_fkey" FOREIGN KEY ("apiKeyId") REFERENCES "ApiKey"("id") ON DELETE CASCADE ON UPDATE CASCADE;
