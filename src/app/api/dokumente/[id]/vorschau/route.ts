// Vorschau eines TIFF-Dokuments (Browser zeigen TIFF nicht an): erste Seite als JPEG, gleiche Kopfzeilen wie die
// Datei-Auslieferung (Bild-Richtlinie mit Sandbox, nosniff, no-store). Nur mit Sitzung, unbekannt bzw. kein TIFF → 404.

import { verlangeAkteur } from "@/server/access/akteur";
import { mitFehlerbehandlung } from "@/server/access/antwort";
import { ladeDokumentVorschau } from "@/server/dienste/dokument-vorschau";
import { dateiAntwort } from "@/server/dokument-antwort";

export const GET = mitFehlerbehandlung(async (_request: Request, { params }: RouteContext<"/api/dokumente/[id]/vorschau">) => {
  const akteur = await verlangeAkteur();
  const { id } = await params;
  return dateiAntwort(await ladeDokumentVorschau(akteur, id), false);
});
