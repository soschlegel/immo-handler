-- Paket „luecken3“: wie viel im Eingang des Mieter-Images auf die Übernahme wartet, insgesamt und von einem Absender (Mietverhältnis bzw.
-- Interessent), aus den Größen der wartenden Zeilen. Läuft mit den Rechten des Eigentümers, weil die Rolle des Mieter-Images weder „groesse“ noch
-- „imEingang“ lesen darf (src/server/mieter-rolle/rechte.ts); sie erfährt nur die beiden Summen. Zwei Zeilen mit derselben Datei zählen doppelt,
-- also eher zu viel als zu wenig. Grenzen: src/server/mieter-eingang.ts.
CREATE FUNCTION public.mieter_eingang_bytes(p_art text, p_id text)
RETURNS TABLE (gesamt bigint, absender bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
  SELECT coalesce(sum(w.bytes), 0)::bigint, coalesce(sum(w.bytes) FILTER (WHERE w.art = p_art AND w.id = p_id), 0)::bigint
  FROM (
    SELECT greatest(f."groesse", 0) AS bytes, 'mietverhaeltnis' AS art, s."mietverhaeltnisId" AS id
      FROM public."SchadenFoto" f JOIN public."Schaden" s ON s."id" = f."schadenId" WHERE f."imEingang"
    UNION ALL
    SELECT greatest(u."groesse", 0), 'interessent', u."interessentId" FROM public."InteressentUnterlage" u WHERE u."imEingang"
  ) w
$$;

REVOKE ALL ON FUNCTION public.mieter_eingang_bytes(text, text) FROM PUBLIC;
