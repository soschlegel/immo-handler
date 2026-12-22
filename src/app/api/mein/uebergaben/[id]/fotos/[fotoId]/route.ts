// Foto eines Übergabeprotokolls für Mieter: nur abgeschlossene Protokolle der eigenen Mietverhältnisse (Filter des
// Mieter-Portals); 401 ohne Sitzung, 403 für andere Rollen, Fremdes, Entwürfe und Unbekanntes 404.

import { verlangeSitzungsAkteur } from "@/server/access/akteur";
import { mitFehlerbehandlung } from "@/server/access/antwort";
import { ladeMeinUebergabeFoto } from "@/server/dienste/mieterportal-uebergaben";
import { vorschauAntwort, willVorschau } from "@/server/bildvorschau";
import { dateiAntwort } from "@/server/dokument-antwort";

export const GET = mitFehlerbehandlung(async (request: Request, { params }: RouteContext<"/api/mein/uebergaben/[id]/fotos/[fotoId]">) => {
  const akteur = await verlangeSitzungsAkteur();
  const { id, fotoId } = await params;
  const datei = await ladeMeinUebergabeFoto(akteur, id, fotoId);
  if (willVorschau(request)) return vorschauAntwort(request, datei);
  return dateiAntwort(datei, new URL(request.url).searchParams.has("download"));
});
