// Auslieferung der Datei eines Dokuments. Nur mit Sitzung (401 sonst), unbekannte Id → 404.
// PDF und Bilder dürfen im Browser angezeigt werden, alles andere nur als Download.

import { verlangeAkteur } from "@/server/access/akteur";
import { mitFehlerbehandlung } from "@/server/access/antwort";
import { ladeDokumentDatei } from "@/server/dienste/dokumente";
import { darfInlineAnzeigen } from "@/server/speicher";

/** Content-Disposition mit ASCII-Ersatz und UTF-8-Namen (RFC 6266/5987). */
function disposition(art: "inline" | "attachment", dateiname: string): string {
  const ascii = dateiname.replace(/[^\x20-\x7e]/g, "_").replace(/["\\;]/g, "_");
  return `${art}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(dateiname)}`;
}

export const GET = mitFehlerbehandlung(async (request: Request, { params }: RouteContext<"/api/dokumente/[id]/datei">) => {
  const akteur = await verlangeAkteur();
  const { id } = await params;
  const datei = await ladeDokumentDatei(akteur, id);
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
