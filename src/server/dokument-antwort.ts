// Antwort mit der Datei eines Dokuments: gleiche Kopfzeilen für die Web-Route und die REST-API.
// PDF und Bilder dürfen im Browser angezeigt werden, alles andere nur als Download. Eigene Content-Security-Policy
// je Datei (src/lib/kopfzeilen.ts): Bilder und Downloads in einer Sandbox, PDF nur von der App selbst einbettbar.

import { dateiRichtlinie } from "@/lib/kopfzeilen";
import { darfInlineAnzeigen } from "@/server/speicher";

/** Content-Disposition mit ASCII-Ersatz und UTF-8-Namen (RFC 6266/5987). */
export function disposition(art: "inline" | "attachment", dateiname: string): string {
  const ascii = dateiname.replace(/[^\x20-\x7e]/g, "_").replace(/["\\;]/g, "_");
  return `${art}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(dateiname)}`;
}

export function dateiAntwort(datei: { inhalt: Uint8Array; mimeTyp: string; dateiname: string }, download: boolean): Response {
  const herunterladen = download || !darfInlineAnzeigen(datei.mimeTyp);
  return new Response(new Uint8Array(datei.inhalt), {
    headers: {
      "Content-Type": datei.mimeTyp,
      "Content-Length": String(datei.inhalt.length),
      "Content-Disposition": disposition(herunterladen ? "attachment" : "inline", datei.dateiname),
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": dateiRichtlinie(herunterladen ? "application/octet-stream" : datei.mimeTyp),
      "Cache-Control": "private, no-store",
    },
  });
}
