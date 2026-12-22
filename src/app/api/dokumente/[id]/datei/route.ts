// Auslieferung der Datei eines Dokuments. Nur mit Sitzung (401 sonst), unbekannte Id → 404.
// PDF und Bilder dürfen im Browser angezeigt werden, alles andere nur als Download. `?klein=1` liefert Fotos verkleinert.

import { verlangeAkteur } from "@/server/access/akteur";
import { mitFehlerbehandlung } from "@/server/access/antwort";
import { ladeDokumentDatei } from "@/server/dienste/dokumente";
import { vorschauAntwort, willVorschau } from "@/server/bildvorschau";
import { dateiAntwort } from "@/server/dokument-antwort";

export const GET = mitFehlerbehandlung(async (request: Request, { params }: RouteContext<"/api/dokumente/[id]/datei">) => {
  const akteur = await verlangeAkteur();
  const { id } = await params;
  const datei = await ladeDokumentDatei(akteur, id);
  // `?klein=1`: verkleinerte Vorschau für Kacheln (src/server/bildvorschau.ts), nach derselben Rechteprüfung.
  if (willVorschau(request)) return vorschauAntwort(request, datei);
  return dateiAntwort(datei, new URL(request.url).searchParams.has("download"));
});
