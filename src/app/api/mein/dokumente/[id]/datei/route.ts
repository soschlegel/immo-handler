// Datei-Auslieferung für Mieter: nur Dokumente, die für sie freigegeben und sichtbar sind (Filter wie in /mein).
// Nur mit Mieter-Sitzung (401 ohne Sitzung, 403 für andere Rollen); Fremdes und Unbekanntes → 404.
// Kopfzeilen wie bei allen Dateien: src/server/dokument-antwort.ts.

import { verlangeSitzungsAkteur } from "@/server/access/akteur";
import { mitFehlerbehandlung } from "@/server/access/antwort";
import { ladeMeineDokumentDatei } from "@/server/dienste/mieterportal";
import { vorschauAntwort, willVorschau } from "@/server/bildvorschau";
import { dateiAntwort } from "@/server/dokument-antwort";

export const GET = mitFehlerbehandlung(async (request: Request, { params }: RouteContext<"/api/mein/dokumente/[id]/datei">) => {
  const akteur = await verlangeSitzungsAkteur();
  const { id } = await params;
  const datei = await ladeMeineDokumentDatei(akteur, id);
  if (willVorschau(request)) return vorschauAntwort(request, datei);
  return dateiAntwort(datei, new URL(request.url).searchParams.has("download"));
});