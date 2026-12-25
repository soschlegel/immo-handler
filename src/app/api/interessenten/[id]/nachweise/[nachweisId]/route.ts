// Nachweis eines Interessenten (Paket „interessenten“): nur Verwaltung ab EDITOR über die Web-Sitzung (401 ohne Sitzung, 403 für
// Mieter), mit Eintrag im AuditLog. Über REST und MCP gibt es diese Dateien nicht.

import { verlangeAkteur } from "@/server/access/akteur";
import { mitFehlerbehandlung } from "@/server/access/antwort";
import { ladeNachweis } from "@/server/dienste/interessenten-loeschen";
import { dateiAntwort } from "@/server/dokument-antwort";

export const GET = mitFehlerbehandlung(async (request: Request, { params }: RouteContext<"/api/interessenten/[id]/nachweise/[nachweisId]">) => {
  const akteur = await verlangeAkteur();
  const { id, nachweisId } = await params;
  return dateiAntwort(await ladeNachweis(akteur, id, nachweisId), new URL(request.url).searchParams.has("download"));
});
