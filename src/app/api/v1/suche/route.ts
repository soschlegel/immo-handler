import { EingabeFehler } from "@/server/access/fehler";
import { jsonAntwort } from "@/server/schnittstellen/json-antwort";
import { mitKey, nichtErlaubt } from "@/server/schnittstellen/rest";
import { sucheUeberApi } from "@/server/schnittstellen/suche";

export const dynamic = "force-dynamic";

/** GET /api/v1/suche?q=…&quelle=…&wohnobjekt|wohnung|mietverhaeltnis=…&anzahl=…: Volltextsuche (Lese-Key genügt). */
export const GET = mitKey<Record<string, never>>(async (request, akteur) => {
  const parameter = new URL(request.url).searchParams;
  const namen = [...new Set(parameter.keys())];
  const doppelt = namen.find((k) => parameter.getAll(k).length > 1);
  if (doppelt) throw new EingabeFehler({ [doppelt]: "Parameter mehrfach angegeben." });
  return jsonAntwort(await sucheUeberApi(akteur, Object.fromEntries(namen.map((k) => [k, parameter.get(k)]))));
});
export const POST = nichtErlaubt("GET");
export const PUT = nichtErlaubt("GET");
export const PATCH = nichtErlaubt("GET");
export const DELETE = nichtErlaubt("GET");
