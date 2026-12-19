// Service Worker unter /sw.js (Geltungsbereich „/“). `no-cache`: Der Browser fragt bei jeder Prüfung nach, damit
// eine neue Version sofort ankommt. `Service-Worker-Allowed: /` ist der engste Wert, der den Geltungsbereich „/“
// zulässt. Ohne Anmeldung erreichbar (proxy.ts lässt Pfade mit Dateiendung durch); enthält keine Nutzerdaten.

import { serviceWorkerQuelltext } from "@/lib/pwa/service-worker";
import { VERSION } from "@/version";

// Dynamisch: eine statische Route bekäme von Next eine lange Cache-Dauer.
export const dynamic = "force-dynamic";

export function GET() {
  return new Response(serviceWorkerQuelltext(VERSION, process.env.APP_BUILD_ID), {
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Cache-Control": "no-cache, max-age=0",
      "Service-Worker-Allowed": "/",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
