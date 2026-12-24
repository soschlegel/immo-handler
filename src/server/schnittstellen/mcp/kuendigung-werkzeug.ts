// MCP-Werkzeug „pruefe_kuendigungsfrist“ (Paket „kuendigung“, auch mit Lese-Key): Mietende rechnen, ohne zu speichern.
// Dieselbe Funktion wie über REST.

import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { Akteur } from "@/server/access/regeln";
import { FRIST_BESCHREIBUNG, FRIST_WERKZEUG_FELDER, kuendigungsfristAussen } from "../kuendigung";
import { ausfuehren, LESEN } from "./ergebnis";

export function registriereKuendigungWerkzeug(server: McpServer, akteur: Akteur) {
  server.registerTool(
    "pruefe_kuendigungsfrist",
    {
      title: "Kündigung: Frist und Mietende rechnen",
      description: FRIST_BESCHREIBUNG,
      inputSchema: z.strictObject({ mietverhaeltnisId: z.string().min(1).max(50).describe("Id des Mietverhältnisses"), ...FRIST_WERKZEUG_FELDER }),
      annotations: LESEN,
    },
    async ({ mietverhaeltnisId, ...eingabe }) => ausfuehren(() => kuendigungsfristAussen(akteur, mietverhaeltnisId as string, eingabe)),
  );
}
