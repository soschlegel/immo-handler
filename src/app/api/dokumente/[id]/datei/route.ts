// Auslieferung der Datei eines Dokuments. Nur mit Sitzung (401 sonst), unbekannte Id → 404.
// PDF und Bilder dürfen im Browser angezeigt werden, alles andere nur als Download.

import { verlangeAkteur } from "@/server/access/akteur";
import { mitFehlerbehandlung } from "@/server/access/antwort";
import { ladeDokumentDatei } from "@/server/dienste/dokumente";
import { dateiAntwort } from "@/server/dokument-antwort";

export const GET = mitFehlerbehandlung(async (request: Request, { params }: RouteContext<"/api/dokumente/[id]/datei">) => {
  const akteur = await verlangeAkteur();
  const { id } = await params;
  const datei = await ladeDokumentDatei(akteur, id);
  return dateiAntwort(datei, new URL(request.url).searchParams.has("download"));
});
