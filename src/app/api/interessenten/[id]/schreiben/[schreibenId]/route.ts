// Mietangebot oder Vertragsentwurf eines Interessenten (Paket „neuvermietung“): nur Verwaltung ab EDITOR über die Web-Sitzung, mit Eintrag im
// AuditLog. Über REST und MCP gibt es diese Dateien nicht.

import { verlangeAkteur } from "@/server/access/akteur";
import { mitFehlerbehandlung } from "@/server/access/antwort";
import { ladeInteressentSchreiben } from "@/server/dienste/interessenten-schreiben";
import { dateiAntwort } from "@/server/dokument-antwort";

export const GET = mitFehlerbehandlung(async (request: Request, { params }: RouteContext<"/api/interessenten/[id]/schreiben/[schreibenId]">) => {
  const akteur = await verlangeAkteur();
  const { id, schreibenId } = await params;
  return dateiAntwort(await ladeInteressentSchreiben(akteur, id, schreibenId), new URL(request.url).searchParams.has("download"));
});
