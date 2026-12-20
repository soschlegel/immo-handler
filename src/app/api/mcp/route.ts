import { createMcpHandler } from "@modelcontextprotocol/server";
import { VerbotenFehler } from "@/server/access/fehler";
import { verlangeKeyAkteur } from "@/server/access/key-akteur";
import { darfSchreiben, type Akteur } from "@/server/access/regeln";
import { appBasis } from "@/server/gmail/basis";
import { fremdeHerkunft } from "@/server/herkunft";
import { baueMcpServer } from "@/server/schnittstellen/mcp/server";
import { apiFehler } from "@/server/schnittstellen/rest";

export const dynamic = "force-dynamic";

/** Rumpfgrenze: 1 MB; mit Schreibrecht mehr, damit `upload_dokument` mit 1 MB Base64 (≈ 1,34 MB) durchpasst. */
const MAX_RUMPF_LESEN = 1_000_000;
const MAX_RUMPF_SCHREIBEN = 1_500_000;

// Streamable HTTP, zustandslos: je Anfrage ein frischer Server mit den Werkzeugen des Keys.
// Ältere Clients (Protokoll 2025, mit `initialize`) bedient der zustandslose Rückfallweg des SDK.
function handler(maxRequestBodySize: number) {
  return createMcpHandler(
    ({ authInfo }) => {
      const akteur = authInfo?.extra?.akteur as Akteur | undefined;
      if (!akteur) throw new Error("MCP ohne geprüften Akteur.");
      return baueMcpServer(akteur, (authInfo?.extra?.basis as string | undefined) ?? "");
    },
    { legacy: "stateless", maxRequestBodySize },
  );
}
const handlerLesen = handler(MAX_RUMPF_LESEN);
const handlerSchreiben = handler(MAX_RUMPF_SCHREIBEN);

async function bearbeite(request: Request): Promise<Response> {
  try {
    // Browser-Anfragen von fremden Seiten ablehnen (Vergleich mit dem eigenen Ursprung aus AUTH_URL).
    if (fremdeHerkunft(request)) throw new VerbotenFehler("Fremde Herkunft.");
    const akteur = await verlangeKeyAkteur(request);
    if (akteur.art !== "key") throw new VerbotenFehler();
    // Im authInfo steht nur das Präfix, nie der Key selbst.
    return await (darfSchreiben(akteur) ? handlerSchreiben : handlerLesen).fetch(request, {
      authInfo: {
        token: akteur.keyPraefix,
        clientId: akteur.keyPraefix,
        scopes: [akteur.scope],
        extra: { akteur, basis: appBasis(request) },
      },
    });
  } catch (fehler) {
    return apiFehler(fehler);
  }
}

export const POST = bearbeite;
export const GET = bearbeite;
export const DELETE = bearbeite;
