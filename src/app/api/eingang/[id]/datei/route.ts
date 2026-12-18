// Datei eines Eintrags im Eingang ansehen. Nur der eigene Eingang (fremde oder unbekannte Ids → 404), nur ab
// EDITOR über die Web-Sitzung (401 ohne Sitzung, 403 für Betrachter und Mieter). Wie bei Dokumenten: PDF und
// Bilder im Browser, alles andere nur als Download; nie zwischenspeichern.

import { verlangeAkteur } from "@/server/access/akteur";
import { mitFehlerbehandlung } from "@/server/access/antwort";
import { ladeEingangsDatei } from "@/server/dienste/eingang";
import { darfInlineAnzeigen } from "@/server/speicher";

function disposition(art: "inline" | "attachment", dateiname: string): string {
  const ascii = dateiname.replace(/[^\x20-\x7e]/g, "_").replace(/["\\;]/g, "_");
  return `${art}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(dateiname)}`;
}

export const GET = mitFehlerbehandlung(async (request: Request, { params }: RouteContext<"/api/eingang/[id]/datei">) => {
  const akteur = await verlangeAkteur();
  const { id } = await params;
  const datei = await ladeEingangsDatei(akteur, id);
  const herunterladen = new URL(request.url).searchParams.has("download") || !darfInlineAnzeigen(datei.mimeTyp);
  return new Response(new Uint8Array(datei.inhalt), {
    headers: {
      "Content-Type": datei.mimeTyp,
      "Content-Length": String(datei.inhalt.length),
      "Content-Disposition": disposition(herunterladen ? "attachment" : "inline", datei.dateiname),
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
});
