// Rückweg von Google: nur ADMIN in der Web-Sitzung, mit passendem Cookie und state. Das Cookie gilt einmal und
// wird immer gelöscht. Tokens gehen nie an den Browser; Meldungen sind feste Texte (Kennung im Abfrageteil).

import { NextResponse } from "next/server";
import { bereichAdresse } from "@/lib/einstellungen/bereiche";
import { ladeAkteur } from "@/server/access/akteur";
import { ZugriffsFehler } from "@/server/access/fehler";
import { CallbackFehler, schliesseGmailVerbindungAb } from "@/server/dienste/gmail-verbindung";
import { appBasis } from "@/server/gmail/basis";
import { OAUTH_COOKIE, OAUTH_COOKIE_PFAD } from "@/server/gmail/oauth";

function lesenCookie(request: Request): string | undefined {
  const kopf = request.headers.get("cookie") ?? "";
  for (const teil of kopf.split(";")) {
    const [name, ...rest] = teil.trim().split("=");
    if (name === OAUTH_COOKIE) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

function zurueck(basis: string, ergebnis: string): NextResponse {
  // Ergebnis im Bereich Automatik › Gmail; „verboten“ dorthin nicht (für Nicht-Admins gibt es den Bereich nicht).
  const ziel =
    ergebnis === "verboten"
      ? bereichAdresse("allgemein")
      : bereichAdresse("automatik", { abfrage: `gmail=${encodeURIComponent(ergebnis)}`, anker: "gmail" });
  const antwort = NextResponse.redirect(`${basis}${ziel}`, 303);
  antwort.cookies.set(OAUTH_COOKIE, "", { httpOnly: true, sameSite: "lax", path: OAUTH_COOKIE_PFAD, maxAge: 0 });
  antwort.headers.set("Cache-Control", "no-store");
  antwort.headers.set("Referrer-Policy", "no-referrer");
  return antwort;
}

export async function GET(request: Request): Promise<Response> {
  const basis = appBasis(request);
  const akteur = await ladeAkteur();
  if (!akteur) return zurueck(basis, "anmelden");
  const q = new URL(request.url).searchParams;
  try {
    await schliesseGmailVerbindungAb(akteur, {
      code: q.get("code"),
      state: q.get("state"),
      fehler: q.get("error"),
      cookie: lesenCookie(request),
      basis,
    });
    return zurueck(basis, "verbunden");
  } catch (fehler) {
    if (fehler instanceof CallbackFehler) return zurueck(basis, fehler.grund);
    if (fehler instanceof ZugriffsFehler) return zurueck(basis, fehler.status === 403 ? "verboten" : "fehler");
    console.error("Gmail-Callback:", fehler instanceof Error ? fehler.name : "Fehler");
    return zurueck(basis, "fehler");
  }
}
