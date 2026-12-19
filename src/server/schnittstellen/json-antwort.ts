/** Erfolgsantwort der REST-API: `{ daten }`, nie zwischengespeichert. */
export function jsonAntwort(daten: unknown, status = 200, kopf: Record<string, string> = {}): Response {
  return Response.json({ daten }, { status, headers: { "Cache-Control": "no-store", ...kopf } });
}
