// Datei eines Eintrags im Eingang ansehen. Nur der eigene Eingang (fremde oder unbekannte Ids → 404), nur ab
// EDITOR über die Web-Sitzung (401 ohne Sitzung, 403 für Betrachter und Mieter). Wie bei Dokumenten: PDF und
// Bilder im Browser, alles andere nur als Download; nie zwischenspeichern (Kopfzeilen: src/server/dokument-antwort.ts).

import { verlangeAkteur } from "@/server/access/akteur";
import { mitFehlerbehandlung } from "@/server/access/antwort";
import { vorschauAntwort, willVorschau } from "@/server/bildvorschau";
import { ladeEingangsDatei } from "@/server/dienste/eingang";
import { dateiAntwort } from "@/server/dokument-antwort";

export const GET = mitFehlerbehandlung(async (request: Request, { params }: RouteContext<"/api/eingang/[id]/datei">) => {
  const akteur = await verlangeAkteur();
  const { id } = await params;
  const datei = await ladeEingangsDatei(akteur, id);
  // Kachel beim Zusammenfügen von Fotos (Paket „fotos“)
  if (willVorschau(request) && datei.mimeTyp.startsWith("image/")) return vorschauAntwort(request, datei);
  return dateiAntwort(datei, new URL(request.url).searchParams.has("download"));
});