// Start des Gmail-Verbindens (nur ADMIN in der Web-Sitzung, POST vom eigenen Ursprung): setzt das kurzlebige
// HttpOnly-Cookie mit state und PKCE-Verifier und leitet den Browser zur Zustimmungsseite von Google.

import { NextResponse } from "next/server";
import { verlangeAkteur } from "@/server/access/akteur";
import { mitFehlerbehandlung } from "@/server/access/antwort";
import { VerbotenFehler } from "@/server/access/fehler";
import { beginneGmailVerbindung } from "@/server/dienste/gmail-verbindung";
import { appBasis, vomEigenenUrsprung } from "@/server/gmail/basis";
import { OAUTH_COOKIE, OAUTH_COOKIE_PFAD, OAUTH_DAUER_MS } from "@/server/gmail/oauth";

export const POST = mitFehlerbehandlung(async (request: Request) => {
  const akteur = await verlangeAkteur();
  if (!vomEigenenUrsprung(request)) throw new VerbotenFehler("Anfrage von fremder Seite.");
  const basis = appBasis(request);
  // „Senden erlauben“ schickt `senden=ja` mit; der gewöhnliche Knopf schickt keine Felder.
  const senden = (request.headers.get("content-type") ?? "").includes("form") && (await request.formData()).get("senden") === "ja";
  const { url, cookie } = await beginneGmailVerbindung(akteur, basis, senden);
  const antwort = NextResponse.redirect(url, 303);
  antwort.cookies.set(OAUTH_COOKIE, cookie, {
    httpOnly: true,
    // Lax: der Rückweg von Google ist eine Navigation auf oberster Ebene und bringt das Cookie mit.
    sameSite: "lax",
    secure: basis.startsWith("https://"),
    path: OAUTH_COOKIE_PFAD,
    maxAge: Math.floor(OAUTH_DAUER_MS / 1000),
  });
  antwort.headers.set("Cache-Control", "no-store");
  return antwort;
});

export const GET = async () => Response.json({ fehler: "Bitte über Einstellungen › Automatik › Gmail verbinden." }, { status: 405, headers: { Allow: "POST" } });
