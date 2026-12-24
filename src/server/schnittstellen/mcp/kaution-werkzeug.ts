// MCP-Werkzeug „markiere_kaution_erledigt“ (Paket „kaution2“, nur mit Schreib-Key): Kaution eines beendeten Mietverhältnisses
// als erledigt markieren oder die Markierung zurücknehmen. Dieselbe Funktion wie über REST.

import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { Akteur } from "@/server/access/regeln";
import { KAUTION_ERLEDIGT_BESCHREIBUNG, KAUTION_ERLEDIGT_FELDER, kautionErledigtAussen } from "../kaution";
import { ausfuehren, SCHREIBEN } from "./ergebnis";

export function registriereKautionWerkzeug(server: McpServer, akteur: Akteur) {
  server.registerTool(
    "markiere_kaution_erledigt",
    {
      title: "Kaution: als erledigt markieren",
      description: KAUTION_ERLEDIGT_BESCHREIBUNG,
      inputSchema: z.strictObject({ mietverhaeltnisId: z.string().min(1).max(50).describe("Id des Mietverhältnisses"), ...KAUTION_ERLEDIGT_FELDER }),
      annotations: SCHREIBEN,
    },
    async ({ mietverhaeltnisId, ...eingabe }) => ausfuehren(() => kautionErledigtAussen(akteur, mietverhaeltnisId as string, eingabe)),
  );
}
