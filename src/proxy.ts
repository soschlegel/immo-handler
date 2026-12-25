import { NextResponse, type NextRequest } from "next/server";
import { brauchtAnmeldung, erzeugeNonce, istHttps, istSeite, kopfzeilenOeffentlicherLink, seitenRichtlinie, sicherheitsKopfzeilen } from "@/lib/kopfzeilen";

// Läuft für alle Anfragen außer den fertigen Build-Dateien unter /_next/static und /_next/image und dem Teilen-Ziel:
//
// 1. Schnelle Vorprüfung der Anmeldung: Seiten ohne Sitzungs-Cookie gehen direkt zur Anmeldung. Die eigentliche
//    Prüfung (Sitzung in der Datenbank, Rolle) passiert im Layout bzw. in den Diensten; API-Routen antworten selbst.
// 2. Sicherheits-Kopfzeilen (src/lib/kopfzeilen.ts) für alle Antworten; Seiten zusätzlich die Content-Security-Policy
//    mit Nonce je Anfrage — auf der Anfrage, damit Next.js die Nonce an seine Skripte hängt und das Wurzel-Layout sie
//    lesen kann (x-nonce), und auf der Antwort. API-Routen bekommen keine Seiten-Richtlinie (Dateien setzen ihre
//    eigene, src/server/dokument-antwort.ts).
const COOKIES = ["authjs.session-token", "__Secure-authjs.session-token"];

export function proxy(request: NextRequest) {
  const pfad = request.nextUrl.pathname;
  const https = istHttps(process.env.AUTH_URL);
  const anfrage = new Headers(request.headers);
  // Nie eine vom Client mitgeschickte Richtlinie oder Nonce übernehmen.
  anfrage.delete("content-security-policy");
  anfrage.delete("x-nonce");
  let richtlinie: string | null = null;
  if (istSeite(pfad)) {
    const nonce = erzeugeNonce();
    richtlinie = seitenRichtlinie({ nonce, dev: process.env.NODE_ENV === "development", https });
    anfrage.set("content-security-policy", richtlinie);
    anfrage.set("x-nonce", nonce);
  }

  const antwort =
    brauchtAnmeldung(pfad) && !COOKIES.some((name) => request.cookies.has(name))
      ? NextResponse.redirect(new URL("/anmelden", request.url))
      : NextResponse.next({ request: { headers: anfrage } });
  for (const [name, wert] of Object.entries({ ...sicherheitsKopfzeilen({ https }), ...kopfzeilenOeffentlicherLink(pfad) })) antwort.headers.set(name, wert);
  if (richtlinie) antwort.headers.set("Content-Security-Policy", richtlinie);
  return antwort;
}

export const config = {
  // Ohne das Teilen-Ziel: Next.js reicht Anfragen, die durch den Proxy gehen, nur bis `proxyClientMaxBodySize` (26 MB)
  // weiter und schneidet den Rest ab; dort sind zusammen 60 MB erlaubt. Die Route prüft Herkunft, Sitzung und Größe
  // selbst und setzt die Sicherheits-Kopfzeilen selbst (src/app/api/teilen/route.ts).
  matcher: ["/((?!_next/static/|_next/image|api/teilen$).*)"],
};
