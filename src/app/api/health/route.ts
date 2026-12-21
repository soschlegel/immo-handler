import { datenbankErreichbar } from "@/server/gesundheit";

export const dynamic = "force-dynamic";

/**
 * Healthcheck ohne Anmeldung (Compose-Healthcheck, Reverse Proxy, Warten der Skripte): 200 mit `{"status":"ok"}`,
 * wenn die Datenbank antwortet, sonst 503 mit `{"status":"fehler"}`. Bewusst ohne Version und Einzelheiten — die
 * Version sehen Angemeldete in der Oberfläche.
 */
export async function GET() {
  const ok = await datenbankErreichbar();
  return Response.json(
    { status: ok ? "ok" : "fehler" },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
