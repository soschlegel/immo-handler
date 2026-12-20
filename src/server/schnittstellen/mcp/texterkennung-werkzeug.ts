// MCP-Werkzeug „starte_texterkennung“ (Paket „textki“, nur mit Schreib-Key): Texterkennung für EIN Dokument anstoßen,
// mit denselben Rechten und Ablehnungen wie `POST /api/v1/dokumente/{id}/texterkennung` (Dienst
// `starteTexterkennung`). Kein Massen-Anstoß: den Nachlauf für den Bestand startet nur ein Administrator in der
// Web-Oberfläche. Die Erkennung läuft lokal im Worker; das Ergebnis liest der Assistent später über get_dokument.

import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { ZugriffsFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { starteTexterkennung, TexterkennungNichtVerfuegbarFehler } from "@/server/dienste/texterkennung";
import { ausfuehren, SCHREIBEN } from "./ergebnis";

export const HINWEIS_ERGEBNIS =
  "Die Texterkennung läuft im Hintergrund (je Seite bis zu einigen Minuten). Ergebnis später über get_dokument: texterkennung.status FERTIG, Text mit text=true (textHinweis: kann Fehler enthalten).";

export function registriereTexterkennungWerkzeug(server: McpServer, akteur: Akteur) {
  server.registerTool(
    "starte_texterkennung",
    {
      title: "Dokument: Texterkennung starten",
      description:
        "Startet die Texterkennung (OCR, lokal auf dem Server) für EIN Dokument ohne Textebene: gescanntes PDF, Foto " +
        "eines Schriftstücks oder TIFF. Sinnvoll, wenn get_dokument textLaenge 0 und texterkennung.status KEINE, FEHLER " +
        "oder NICHT_VERFUEGBAR zeigt. Abgelehnt bei Dokumenten mit Textebene, ungeeignetem Typ (nur PDF, JPEG, PNG, " +
        "WebP, TIFF; keine Fotos/Exposés) und wenn der Server keine Texterkennung hat. Nicht für viele Dokumente " +
        "nacheinander: den Nachlauf für den Bestand startet ein Administrator in der Web-Oberfläche.",
      inputSchema: z.strictObject({ id: z.string().min(1).max(50).describe("Id des Dokuments") }),
      annotations: { ...SCHREIBEN, idempotentHint: true },
    },
    async ({ id }) =>
      ausfuehren(async () => {
        let job;
        try {
          job = await starteTexterkennung(akteur, id);
        } catch (fehler) {
          if (fehler instanceof TexterkennungNichtVerfuegbarFehler) throw new ZugriffsFehler(fehler.message, 409);
          throw fehler;
        }
        return { dokumentId: id, jobId: job.jobId, neu: job.neu, ocrStatus: "AUSSTEHEND", hinweis: HINWEIS_ERGEBNIS };
      }),
  );
}
