import { unterpfad } from "@/server/schnittstellen/rest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET/POST /api/v1/{art}/{id}/{unterpfad}: z. B. `dokumente/{id}/datei`, `dokumente/{id}/ki-auswertung`,
 * `abrechnungen/{id}/ki-vorschlaege`. Andere Methoden → 405.
 */
export const GET = unterpfad.GET;
export const POST = unterpfad.POST;
export const PATCH = unterpfad.andere;
export const PUT = unterpfad.andere;
export const DELETE = unterpfad.andere;
