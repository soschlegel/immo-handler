// Foto eines Übergabeprotokolls (Verwaltung): ab VIEWER über die Web-Sitzung (401 ohne Sitzung, 403 für Mieter);
// das Foto muss zum Protokoll gehören, sonst 404. Nie zwischenspeichern, Typ nicht erraten lassen.

import { verlangeAkteur } from "@/server/access/akteur";
import { mitFehlerbehandlung } from "@/server/access/antwort";
import { ladeUebergabeFoto } from "@/server/dienste/uebergabe-dateien";
import { vorschauAntwort, willVorschau } from "@/server/bildvorschau";
import { dateiAntwort } from "@/server/dokument-antwort";

export const GET = mitFehlerbehandlung(async (request: Request, { params }: RouteContext<"/api/uebergaben/[id]/fotos/[fotoId]">) => {
  const akteur = await verlangeAkteur();
  const { id, fotoId } = await params;
  const datei = await ladeUebergabeFoto(akteur, id, fotoId);
  // `?klein=1`: verkleinerte Vorschau für Kacheln, nach derselben Prüfung.
  if (willVorschau(request)) return vorschauAntwort(request, datei);
  return dateiAntwort(datei, new URL(request.url).searchParams.has("download"));
});
