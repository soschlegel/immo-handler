import { datenbankErreichbar } from "@/server/gesundheit";
import { VERSION } from "@/version";

export const dynamic = "force-dynamic";

/** Healthcheck ohne Anmeldung: 200, wenn die Datenbank antwortet, sonst 503. */
export async function GET() {
  const datenbank = await datenbankErreichbar();
  return Response.json(
    { status: datenbank ? "ok" : "fehler", datenbank, version: VERSION },
    { status: datenbank ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
