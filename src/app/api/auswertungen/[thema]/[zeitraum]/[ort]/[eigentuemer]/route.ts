// PDF einer Auswertung (Paket „auswertungen“), beim Abruf erzeugt, z. B. /api/auswertungen/ueberschuss/2022-2026/alle/alle. Nur mit
// Web-Sitzung ab VIEWER; Unbekanntes und Fremdes → 404. Höchstens zwei Exporte gleichzeitig (429, lesbarer Text).

import { verlangeAkteur } from "@/server/access/akteur";
import { mitFehlerbehandlung } from "@/server/access/antwort";
import { ZuVieleAnfragenFehler } from "@/server/access/fehler";
import { erzeugeAuswertungPdf } from "@/server/dienste/auswertungen-pdf";
import { dateiAntwort } from "@/server/dokument-antwort";
import { plaetze } from "@/server/last/plaetze";

export const GET = mitFehlerbehandlung(async (request: Request, { params }: RouteContext<"/api/auswertungen/[thema]/[zeitraum]/[ort]/[eigentuemer]">) => {
  const akteur = await verlangeAkteur();
  const { thema, zeitraum, ort, eigentuemer } = await params;
  try {
    const datei = await plaetze.export.mit(() => erzeugeAuswertungPdf(akteur, [thema, zeitraum, ort, eigentuemer]));
    return dateiAntwort(datei, new URL(request.url).searchParams.has("download"));
  } catch (fehler) {
    if (!(fehler instanceof ZuVieleAnfragenFehler)) throw fehler;
    return new Response(fehler.message, { status: 429, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store", "Retry-After": String(fehler.wartenSekunden) } });
  }
});
