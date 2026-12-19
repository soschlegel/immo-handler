// Foto eines Übergabeprotokolls (Verwaltung): ab VIEWER über die Web-Sitzung (401 ohne Sitzung, 403 für Mieter);
// das Foto muss zum Protokoll gehören, sonst 404. Nie zwischenspeichern, Typ nicht erraten lassen.

import { verlangeAkteur } from "@/server/access/akteur";
import { mitFehlerbehandlung } from "@/server/access/antwort";
import { ladeUebergabeFoto } from "@/server/dienste/uebergabe-dateien";
import { dateiAntwort } from "@/server/dokument-antwort";

export const GET = mitFehlerbehandlung(async (request: Request, { params }: RouteContext<"/api/uebergaben/[id]/fotos/[fotoId]">) => {
  const akteur = await verlangeAkteur();
  const { id, fotoId } = await params;
  return dateiAntwort(await ladeUebergabeFoto(akteur, id, fotoId), new URL(request.url).searchParams.has("download"));
});
