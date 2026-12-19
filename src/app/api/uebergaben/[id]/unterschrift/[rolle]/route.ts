// Unterschrift (PNG) eines Übergabeprotokolls (Verwaltung): ab VIEWER über die Web-Sitzung; Rolle „vermieter“ oder
// „mieter“, sonst 404.

import { verlangeAkteur } from "@/server/access/akteur";
import { mitFehlerbehandlung } from "@/server/access/antwort";
import { ladeUebergabeUnterschrift } from "@/server/dienste/uebergabe-dateien";
import { dateiAntwort } from "@/server/dokument-antwort";

export const GET = mitFehlerbehandlung(async (_: Request, { params }: RouteContext<"/api/uebergaben/[id]/unterschrift/[rolle]">) => {
  const akteur = await verlangeAkteur();
  const { id, rolle } = await params;
  return dateiAntwort(await ladeUebergabeUnterschrift(akteur, id, rolle), false);
});
