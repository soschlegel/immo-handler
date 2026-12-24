// MCP-Werkzeug „pruefe_mieterhoehung“ (Paket „mieterhoehung“): rechnet, ohne zu speichern; auch mit Lese-Key. Dieselbe Funktion
// wie über REST.

import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { Akteur } from "@/server/access/regeln";
import { PRUEFEN_BESCHREIBUNG, PRUEFEN_FELDER, pruefeMieterhoehungAussen } from "../mieterhoehung";
import { ausfuehren, LESEN } from "./ergebnis";

export function registriereMieterhoehungWerkzeug(server: McpServer, akteur: Akteur) {
  server.registerTool(
    "pruefe_mieterhoehung",
    {
      title: "Mieterhöhung prüfen (rechnet nur)",
      description: PRUEFEN_BESCHREIBUNG,
      inputSchema: z.strictObject({ mietverhaeltnisId: z.string().min(1).max(50).describe("Id des Mietverhältnisses"), ...PRUEFEN_FELDER }),
      annotations: LESEN,
    },
    async ({ mietverhaeltnisId, ...eingabe }) => ausfuehren(() => pruefeMieterhoehungAussen(akteur, mietverhaeltnisId, eingabe)),
  );
}
