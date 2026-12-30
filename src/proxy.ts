import { NextResponse, type NextRequest } from "next/server";
import { istMieterweg, mieterAdresse } from "@/lib/mieter-image";
import { ansichtCookieName } from "@/lib/mieteransicht";
import { brauchtAnmeldung, erzeugeNonce, istFruehesFormular, istHttps, istSeite, kopfzeilenOeffentlicherLink, seitenRichtlinie, sicherheitsKopfzeilen } from "@/lib/kopfzeilen";

// Läuft für alle Anfragen außer den fertigen Build-Dateien unter /_next/static und /_next/image und dem Teilen-Ziel:
//
// 1. Schnelle Vorprüfung der Anmeldung: Seiten ohne Sitzungs-Cookie gehen direkt zur Anmeldung. Die eigentliche
//    Prüfung (Sitzung in der Datenbank, Rolle) passiert im Layout bzw. in den Diensten; API-Routen antworten selbst.
// 2. Sicherheits-Kopfzeilen (src/lib/kopfzeilen.ts) für alle Antworten; Seiten zusätzlich die Content-Security-Policy
//    mit Nonce je Anfrage — auf der Anfrage, damit Next.js die Nonce an seine Skripte hängt und das Wurzel-Layout sie
//    lesen kann (x-nonce), und auf der Antwort. API-Routen bekommen keine Seiten-Richtlinie (Dateien setzen ihre
//    eigene, src/server/dokument-antwort.ts).
// 3. Mit gesetzter Mieter-Adresse (MIETER_URL, nur in der Verwaltung) enden die Wege der Mieter und Interessenten hier: eine Seite mit
//    Verweis auf die neue Adresse, für jeden Weg dieselbe und ohne Blick in die Datenbank; Datei-Routen und alles außer GET ergeben 404.
//    Server Actions lassen sich auch über andere Adressen aufrufen; deshalb lehnen die Dienste zusätzlich selbst ab (mieterwegeHier).
//
// 4. Ein Formular, das der Browser vor der Übernahme durch React selbst abschickt (src/lib/kopfzeilen.ts, istFruehesFormular), führt mit 303
//    auf dieselbe Seite zurück. Die Eingaben liest niemand; sie stehen weder in der Adresse noch in einem Protokoll, und Neuladen sendet nichts erneut.
const COOKIES = ["authjs.session-token", "__Secure-authjs.session-token", ansichtCookieName(false), ansichtCookieName(true)];
/** Der aufgerufene Weg für die Seite „/mieter-adresse“ (Umschreiben ändert die Adresse im Browser nicht). */
const WEG_KOPF = "x-mieterweg";
const OHNE_SPUR = { "Referrer-Policy": "no-referrer", "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow, noarchive" };

export function proxy(request: NextRequest) {
  const pfad = request.nextUrl.pathname;
  const https = istHttps(process.env.AUTH_URL);
  const anfrage = new Headers(request.headers);
  // Nie eine vom Client mitgeschickte Richtlinie oder Nonce übernehmen.
  anfrage.delete("content-security-policy");
  anfrage.delete("x-nonce");
  anfrage.delete(WEG_KOPF);
  const umgezogen = mieterAdresse() !== null && istMieterweg(pfad);
  if (umgezogen && (!istSeite(pfad) || !["GET", "HEAD"].includes(request.method))) {
    return NextResponse.json({ fehler: "Nicht gefunden." }, { status: 404, headers: { ...sicherheitsKopfzeilen({ https }), ...OHNE_SPUR } });
  }
  if (istFruehesFormular(pfad, request.method, request.headers)) {
    return NextResponse.redirect(request.nextUrl, { status: 303, headers: { ...sicherheitsKopfzeilen({ https }), ...kopfzeilenOeffentlicherLink(pfad) } });
  }
  let richtlinie: string | null = null;
  if (istSeite(pfad)) {
    const nonce = erzeugeNonce();
    richtlinie = seitenRichtlinie({ nonce, dev: process.env.NODE_ENV === "development", https });
    anfrage.set("content-security-policy", richtlinie);
    anfrage.set("x-nonce", nonce);
  }

  if (umgezogen) anfrage.set(WEG_KOPF, pfad);
  const antwort = umgezogen
    ? NextResponse.rewrite(new URL("/mieter-adresse", request.url), { request: { headers: anfrage } })
    : brauchtAnmeldung(pfad) && !COOKIES.some((name) => request.cookies.has(name))
      ? NextResponse.redirect(new URL("/anmelden", request.url))
      : NextResponse.next({ request: { headers: anfrage } });
  for (const [name, wert] of Object.entries({ ...sicherheitsKopfzeilen({ https }), ...kopfzeilenOeffentlicherLink(pfad), ...(umgezogen ? OHNE_SPUR : {}) })) antwort.headers.set(name, wert);
  if (richtlinie) antwort.headers.set("Content-Security-Policy", richtlinie);
  return antwort;
}

export const config = {
  // Ohne das Teilen-Ziel: Next.js reicht Anfragen, die durch den Proxy gehen, nur bis `proxyClientMaxBodySize` (26 MB)
  // weiter und schneidet den Rest ab; dort sind zusammen 60 MB erlaubt. Die Route prüft Herkunft, Sitzung und Größe
  // selbst und setzt die Sicherheits-Kopfzeilen selbst (src/app/api/teilen/route.ts).
  matcher: ["/((?!_next/static/|_next/image|api/teilen$).*)"],
};
