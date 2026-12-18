import { createMcpHandler } from "@modelcontextprotocol/server";
import { VerbotenFehler } from "@/server/access/fehler";
import { verlangeKeyAkteur } from "@/server/access/key-akteur";
import type { Akteur } from "@/server/access/regeln";
import { baueMcpServer } from "@/server/schnittstellen/mcp/server";
import { apiFehler } from "@/server/schnittstellen/rest";

export const dynamic = "force-dynamic";

// Streamable HTTP, zustandslos: je Anfrage ein frischer Server mit den Werkzeugen des Keys.
// Ältere Clients (Protokoll 2025, mit `initialize`) bedient der zustandslose Rückfallweg des SDK.
const handler = createMcpHandler(
  ({ authInfo }) => {
    const akteur = authInfo?.extra?.akteur as Akteur | undefined;
    if (!akteur) throw new Error("MCP ohne geprüften Akteur.");
    return baueMcpServer(akteur);
  },
  { legacy: "stateless", maxRequestBodySize: 1_000_000 },
);

/** Browser-Anfragen von fremden Seiten ablehnen (Origin gesetzt und nicht diese Adresse). */
function fremdeHerkunft(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).host !== new URL(request.url).host;
  } catch {
    return true;
  }
}

async function bearbeite(request: Request): Promise<Response> {
  try {
    if (fremdeHerkunft(request)) throw new VerbotenFehler("Fremde Herkunft.");
    const akteur = await verlangeKeyAkteur(request);
    if (akteur.art !== "key") throw new VerbotenFehler();
    // Im authInfo steht nur das Präfix, nie der Key selbst.
    return await handler.fetch(request, {
      authInfo: { token: akteur.keyPraefix, clientId: akteur.keyPraefix, scopes: [akteur.scope], extra: { akteur } },
    });
  } catch (fehler) {
    return apiFehler(fehler);
  }
}

export const POST = bearbeite;
export const GET = bearbeite;
export const DELETE = bearbeite;
