-- CreateTable
CREATE TABLE "Anmeldeversuch" (
    "bereich" TEXT NOT NULL,
    "schluessel" TEXT NOT NULL,
    "beginn" TIMESTAMP(3) NOT NULL,
    "anzahl" INTEGER NOT NULL,

    CONSTRAINT "Anmeldeversuch_pkey" PRIMARY KEY ("bereich","schluessel")
);

-- CreateIndex
CREATE INDEX "Anmeldeversuch_beginn_idx" ON "Anmeldeversuch"("beginn");

-- Paket „luecken2“: zählt einen Anmeldeversuch in einem Befehl und liefert den Stand im laufenden Fenster (15 Minuten ab dem ersten Versuch).
-- Einziger Schreibweg für Verwaltung und Mieter-Image. Läuft mit den Rechten des Eigentümers, damit die Rolle des Mieter-Images kein Recht
-- an der Tabelle braucht: Sie kann nur hochzählen, nicht lesen, zurücksetzen oder löschen, und nur Bereiche mit der Vorsilbe „mieter-“
-- (src/server/mieter-rolle/rechte.ts). Zeit und Fenster sind deshalb keine Parameter.
-- lock_timeout: Wer eine Zeile in einer offenen Transaktion festhält, blockiert andere höchstens 5 Sekunden; danach scheitert deren Versuch.
CREATE FUNCTION public.zaehle_anmeldeversuch(p_bereich text, p_schluessel text)
RETURNS TABLE (versuche integer, warten integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
SET lock_timeout = '5s'
AS $$
DECLARE
  v_fenster CONSTANT interval := interval '15 minutes';
  v_jetzt timestamp(3) := clock_timestamp() AT TIME ZONE 'UTC';
BEGIN
  IF NOT pg_has_role(session_user, current_user, 'MEMBER') AND p_bereich NOT LIKE 'mieter-%' THEN
    RAISE EXCEPTION 'Diesen Bereich darf die Rolle nicht zaehlen.' USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_bereich IS NULL OR length(p_bereich) > 64 OR p_schluessel IS NULL OR p_schluessel !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'Ungueltiger Schluessel.' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  RETURN QUERY
    INSERT INTO public."Anmeldeversuch" AS a ("bereich", "schluessel", "beginn", "anzahl")
    VALUES (p_bereich, p_schluessel, v_jetzt, 1)
    ON CONFLICT ("bereich", "schluessel") DO UPDATE SET
      "beginn" = CASE WHEN a."beginn" <= v_jetzt - v_fenster THEN v_jetzt ELSE a."beginn" END,
      "anzahl" = CASE WHEN a."beginn" <= v_jetzt - v_fenster THEN 1 ELSE least(a."anzahl" + 1, 1000000) END
    RETURNING a."anzahl", greatest(1, ceil(extract(epoch FROM a."beginn" + v_fenster - v_jetzt)))::integer;
END
$$;

REVOKE ALL ON FUNCTION public.zaehle_anmeldeversuch(text, text) FROM PUBLIC;
