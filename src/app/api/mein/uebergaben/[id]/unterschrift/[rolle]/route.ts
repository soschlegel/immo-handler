// Unterschrift (PNG) eines Übergabeprotokolls für Mieter: nur abgeschlossene Protokolle der eigenen Mietverhältnisse.

import { verlangeSitzungsAkteur } from "@/server/access/akteur";
import { mitFehlerbehandlung } from "@/server/access/antwort";
import { ladeMeineUebergabeUnterschrift } from "@/server/dienste/mieterportal-uebergaben";
import { dateiAntwort } from "@/server/dokument-antwort";

export const GET = mitFehlerbehandlung(async (_: Request, { params }: RouteContext<"/api/mein/uebergaben/[id]/unterschrift/[rolle]">) => {
  const akteur = await verlangeSitzungsAkteur();
  const { id, rolle } = await params;
  return dateiAntwort(await ladeMeineUebergabeUnterschrift(akteur, id, rolle), false);
});
