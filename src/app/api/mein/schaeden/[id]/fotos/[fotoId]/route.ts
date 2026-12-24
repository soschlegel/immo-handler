// Foto einer Schadensmeldung für Mieter: nur selbst hochgeladene Fotos der eigenen Meldungen (Filter im Dienst); 401 ohne
// Sitzung, 403 für andere Rollen, Fremdes, Fotos der Verwaltung und Unbekanntes 404.

import { verlangeSitzungsAkteur } from "@/server/access/akteur";
import { mitFehlerbehandlung } from "@/server/access/antwort";
import { vorschauAntwort, willVorschau } from "@/server/bildvorschau";
import { ladeMeinSchadenFoto } from "@/server/dienste/mieterportal-schaeden";
import { dateiAntwort } from "@/server/dokument-antwort";

export const GET = mitFehlerbehandlung(async (request: Request, { params }: RouteContext<"/api/mein/schaeden/[id]/fotos/[fotoId]">) => {
  const akteur = await verlangeSitzungsAkteur();
  const { id, fotoId } = await params;
  const datei = await ladeMeinSchadenFoto(akteur, id, fotoId);
  if (willVorschau(request)) return vorschauAntwort(request, datei);
  return dateiAntwort(datei, new URL(request.url).searchParams.has("download"));
});
