import { listeOderAnlegen, nichtErlaubt } from "@/server/schnittstellen/rest";

export const dynamic = "force-dynamic";

/** GET /api/v1/{art}: Liste (Filter als Abfrageparameter). POST: anlegen (nur mit Schreib-Key). */
export const GET = listeOderAnlegen.GET;
export const POST = listeOderAnlegen.POST;
export const PUT = nichtErlaubt("GET, POST");
export const PATCH = nichtErlaubt("GET, POST");
export const DELETE = nichtErlaubt("GET, POST");
