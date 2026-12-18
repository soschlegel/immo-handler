import { ladeKennzahlen } from "@/server/dienste/uebersicht";
import { uebersichtAus } from "@/server/schnittstellen/ausgabe";
import { mitKey, nichtErlaubt } from "@/server/schnittstellen/rest";

export const dynamic = "force-dynamic";

/** GET /api/v1/uebersicht: Kennzahlen des Bestands. */
export const GET = mitKey(async (_request, akteur) =>
  Response.json({ daten: uebersichtAus(await ladeKennzahlen(akteur)) }, { headers: { "Cache-Control": "no-store" } }),
);
export const POST = nichtErlaubt("GET");
export const PUT = nichtErlaubt("GET");
export const PATCH = nichtErlaubt("GET");
export const DELETE = nichtErlaubt("GET");
