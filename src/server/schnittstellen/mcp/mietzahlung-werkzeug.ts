// MCP-Werkzeug „erfasse_mietzahlung“ (Paket „mietkonto“, nur mit Schreib-Key): eine Mietzahlung (Datum, Betrag) an
// einem Mietverhältnis erfassen, damit ein Assistent Zahlungen aus einem Kontoauszug eintragen kann. Dieselbe Regel
// wie in der Web-Oberfläche und über REST (`erfasseMietzahlungAussen` → Dienst `erfasseMietzahlung`).

import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { Akteur } from "@/server/access/regeln";
import { erfasseMietzahlungAussen, MIETZAHLUNG_BESCHREIBUNG, MIETZAHLUNG_FELDER } from "../mietkonto";
import { ausfuehren, SCHREIBEN } from "./ergebnis";

export function registriereMietzahlungWerkzeug(server: McpServer, akteur: Akteur) {
  server.registerTool(
    "erfasse_mietzahlung",
    {
      title: "Mietverhältnis: Mietzahlung erfassen",
      description: MIETZAHLUNG_BESCHREIBUNG,
      inputSchema: z.strictObject({ mietverhaeltnisId: z.string().min(1).max(50).describe("Id des Mietverhältnisses"), ...MIETZAHLUNG_FELDER }),
      annotations: SCHREIBEN,
    },
    async ({ mietverhaeltnisId, ...eingabe }) => ausfuehren(() => erfasseMietzahlungAussen(akteur, mietverhaeltnisId as string, eingabe)),
  );
}
