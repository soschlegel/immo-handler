// MCP-Werkzeug „erfasse_anfahrt“ (Paket „steuer2“, nur mit Schreib-Key): eine Fahrt zur Einheit als Buchung der Kategorie
// Fahrtkosten. Dieselbe Funktion wie über REST und in der Web-Oberfläche (`erfasseAnfahrtAussen` → `erfasseAnfahrt`).

import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { Akteur } from "@/server/access/regeln";
import { ANFAHRT_BESCHREIBUNG, ANFAHRT_FELDER, erfasseAnfahrtAussen } from "../anfahrt";
import { ausfuehren, SCHREIBEN } from "./ergebnis";

export function registriereAnfahrtWerkzeug(server: McpServer, akteur: Akteur) {
  server.registerTool(
    "erfasse_anfahrt",
    {
      title: "Einheit: Anfahrt erfassen",
      description: ANFAHRT_BESCHREIBUNG,
      inputSchema: z.strictObject({ wohnungId: z.string().min(1).max(50).describe("Id der Einheit"), ...ANFAHRT_FELDER }),
      annotations: SCHREIBEN,
    },
    async ({ wohnungId, ...eingabe }) => ausfuehren(() => erfasseAnfahrtAussen(akteur, wohnungId as string, eingabe)),
  );
}
