-- Paket „Suche und Schnittstellen 2“: rein ergänzend. Volltext-Indizes (GIN, deutsche Konfiguration) über
-- Dokumente und E-Mails.
--
-- Form: Ausdrucks-Index statt gespeicherter tsvector-Spalte. Die Tabellen bleiben unverändert, Prisma schreibt
-- sie wie bisher, und `prisma migrate dev` meldet keine Abweichung (Indizes über Ausdrücke kennt das Schema
-- nicht und lässt sie stehen). Die Suche (src/server/suche/volltext.ts) verwendet wörtlich denselben Ausdruck,
-- sonst nutzt Postgres den Index nicht.
--
-- Der ausgelesene Text geht höchstens mit 300 000 Zeichen in den Vektor ein: ein tsvector darf 1 MB nicht
-- überschreiten, und ein Fehler im Index-Ausdruck würde das Speichern des Dokuments verhindern.

-- CreateIndex
CREATE INDEX "Dokument_volltext_idx" ON "Dokument" USING GIN ((
  setweight(to_tsvector('german'::regconfig, coalesce("titel", '') || ' ' || coalesce("dateiname", '')), 'A')
  || setweight(to_tsvector('german'::regconfig, coalesce("notiz", '')), 'B')
  || setweight(to_tsvector('german'::regconfig, left(coalesce("text", ''), 300000)), 'D')
));

-- CreateIndex
CREATE INDEX "Email_volltext_idx" ON "Email" USING GIN ((
  setweight(to_tsvector('german'::regconfig, coalesce("betreff", '')), 'A')
  || setweight(to_tsvector('german'::regconfig, coalesce("von", '')), 'B')
  || setweight(to_tsvector('german'::regconfig, left(coalesce("text", ''), 300000)), 'D')
));
