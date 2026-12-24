-- Paket „nacharbeit5“: Neben der Kündigung der einen Seite lässt sich eine der anderen erfassen.
--
-- Bewusster Schritt: Der Teil-Index „höchstens eine offene Kündigung je Mietverhältnis“ wird durch „höchstens eine offene
-- Kündigung je Mietverhältnis und Seite“ ersetzt. Der neue ist weiter als der alte; vorhandene Daten erfüllen ihn also immer.
-- Zuerst entsteht der neue, dann entfällt der alte. Daten ändern sich nicht.
-- Von Hand entfernt: DROP der beiden Teil-Indizes an "Vertragsunterschrift" (stehen nur in der Migration „vertrag“).

-- CreateIndex
CREATE UNIQUE INDEX "Kuendigung_offen_je_seite_key" ON "Kuendigung"("mietverhaeltnisId", "von") WHERE (status <> 'ZURUECKGENOMMEN');

-- DropIndex (ersetzt durch den Index oben)
DROP INDEX "Kuendigung_offen_key";
