import { bereiteSuchanfrageAuf, MAX_LAENGE } from "@/lib/suche";
import { verlangeAkteur } from "@/server/access/akteur";
import { mitFehlerbehandlung } from "@/server/access/antwort";
import { schlageVor } from "@/server/dienste/schnellsuche";

export const dynamic = "force-dynamic";

const KOPF = { "Cache-Control": "private, no-store" };
/** Reicht für die längste Eingabe, auch wenn jedes Zeichen als Folge aus JSON-Escapes kommt. */
const MAX_ZEICHEN = MAX_LAENGE * 6 + 50;

/**
 * POST /api/suche/vorschlaege { q }: Vorschläge beim Tippen, nur mit Web-Sitzung. Liest nur; als POST, damit der Suchbegriff nicht in
 * Zugriffsprotokollen (Proxy, Server) steht.
 */
export const POST = mitFehlerbehandlung(async (request: Request) => {
  const akteur = await verlangeAkteur();
  const text = await request.text();
  let q: unknown;
  try {
    q = text.length <= MAX_ZEICHEN ? (JSON.parse(text) as { q?: unknown } | null)?.q : undefined;
  } catch {
    q = undefined;
  }
  if (!bereiteSuchanfrageAuf(q).ok) return Response.json({ ziele: [], funktionen: [], funktionenZuerst: false }, { headers: KOPF });
  return Response.json(await schlageVor(akteur, q), { headers: KOPF });
});
