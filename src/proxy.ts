import { NextResponse, type NextRequest } from "next/server";

// Schnelle Vorprüfung: ohne Sitzungs-Cookie direkt zur Anmeldung. Die eigentliche Prüfung
// (Sitzung in der Datenbank, Rolle) passiert im Layout bzw. in den Diensten.
const COOKIES = ["authjs.session-token", "__Secure-authjs.session-token"];

export function proxy(request: NextRequest) {
  if (COOKIES.some((name) => request.cookies.has(name))) return NextResponse.next();
  const ziel = new URL("/anmelden", request.url);
  return NextResponse.redirect(ziel);
}

export const config = {
  // Alles außer Anmeldung, Einladungslinks der Mieter, API, Next-Interna und statischen Dateien.
  matcher: ["/((?!anmelden|einladung/|api/|_next/|favicon\\.ico|.*\\.[a-zA-Z0-9]+$).*)"],
};
