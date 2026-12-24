// Foto eines Schadens (Verwaltung): ab VIEWER über die Web-Sitzung (401 ohne Sitzung, 403 für Mieter); das Foto muss zum
// Schaden gehören, sonst 404. `?klein=1`: verkleinerte Vorschau nach derselben Prüfung.

import { verlangeAkteur } from "@/server/access/akteur";
import { mitFehlerbehandlung } from "@/server/access/antwort";
import { vorschauAntwort, willVorschau } from "@/server/bildvorschau";
import { ladeSchadenFoto } from "@/server/dienste/schaeden-fotos";
import { dateiAntwort } from "@/server/dokument-antwort";

export const GET = mitFehlerbehandlung(async (request: Request, { params }: RouteContext<"/api/schaeden/[id]/fotos/[fotoId]">) => {
  const akteur = await verlangeAkteur();
  const { id, fotoId } = await params;
  const datei = await ladeSchadenFoto(akteur, id, fotoId);
  if (willVorschau(request)) return vorschauAntwort(request, datei);
  return dateiAntwort(datei, new URL(request.url).searchParams.has("download"));
});
