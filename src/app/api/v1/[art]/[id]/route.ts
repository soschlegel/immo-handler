import { einzelObjekt, nichtErlaubt } from "@/server/schnittstellen/rest";

export const dynamic = "force-dynamic";

/** GET /api/v1/{art}/{id}: Einzelobjekt. PATCH: ändern mit `base_version` (nur mit Schreib-Key). Kein DELETE. */
export const GET = einzelObjekt.GET;
export const PATCH = einzelObjekt.PATCH;
export const POST = nichtErlaubt("GET, PATCH");
export const PUT = nichtErlaubt("GET, PATCH");
export const DELETE = nichtErlaubt("GET, PATCH");
