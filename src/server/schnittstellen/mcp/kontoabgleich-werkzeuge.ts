// MCP-Werkzeuge des Kontoabgleichs (Paket „konto“, nur mit Schreib-Key): Kontoauszug als CSV-Text einlesen, offene
// Vorschläge buchen (auch mit anderer Zuordnung), mit vorhandener Buchung verknüpfen oder nicht buchen. Dieselben
// Dienste wie Web-Oberfläche und REST; Lesen über liste_kontoumsaetze, get_kontoumsatz, liste_kontoimporte.

import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import type { Akteur } from "@/server/access/regeln";
import {
  AUFTEILEN_FELDER,
  BESTAETIGEN_FELDER,
  bestaetigeKontoumsatzAussen,
  EINLESEN_FELDER,
  leseKontoauszugEin,
  teileKontoumsatzAufAussen,
  UEBERGEHEN_FELDER,
  uebergeheKontoumsatzAussen,
  VERKNUEPFEN_FELDER,
  verknuepfeKontoumsatzAussen,
} from "../kontoabgleich";
import { ausfuehren, SCHREIBEN } from "./ergebnis";

const umsatzId = z.string().min(1).max(50).describe("Id des offenen Umsatzes (liste_kontoumsaetze)");

export const ANWEISUNGEN_KONTO =
  "Kontoabgleich: lese_kontoauszug_ein mit dem Text der CSV-Datei der Bank (kein Bankzugang); die App bucht sichere Treffer (bekannte IBAN und passender Betrag, im selben Monat nichts derselben Art schon gebucht) sofort und legt den Rest als Vorschläge mit Begründung in die Prüfliste (liste_kontoumsaetze). Fragt die App nach Spalten oder Format, mit zuordnung bzw. datumsformat erneut einlesen. Dieselbe Datei erneut einlesen bucht nichts doppelt. Je Vorschlag: bestaetige_kontoumsatz (optional zuordnung für eine andere Zuordnung, merken=true merkt IBAN bzw. Vertragsnummer für künftige sichere Treffer), verknuepfe_kontoumsatz, wenn es schon eine passende Buchung gibt (vorhandeneBuchungen; meldet der Vorschlag einen befund – monat, jahresbetrag, doppelzahlung –, ist es möglicherweise schon gebucht: verknüpfen oder nur nach Rückfrage beim Nutzer mit trotzdem=true buchen), uebergehe_kontoumsatz für Umsätze ohne Bezug zur Vermietung (optional als Regel). Kaution: art KAUTION erfasst beim Bestätigen eine Kautionsbewegung am Mietverhältnis (keine Buchung); KAUTION_WEITERLEITUNG (Weiterleitung auf das Kautionskonto) nie buchen, sondern uebergehe_kontoumsatz. Eine Abbuchung für mehrere Einheiten (z. B. Grundsteuer zweier Wohnungen in einer Lastschrift): teile_kontoumsatz_auf mit Zeilen (Ort, betragCent; zusammen der Betrag) und gemeinsamer Kategorie, erst mit nurPruefen=true; meldet eine Zeile einen befund, je Zeile entscheidung verknuepfen bzw. nur nach Rückfrage trotzdem; merken=true merkt die Aufteilung für das Gegenkonto (art AUFTEILUNG mit ausgerechneten Zeilen). Miete und Darlehensraten nie aufteilen. Im Zweifel den Nutzer fragen; Zurücknehmen geht nur in der Web-Oberfläche.";

export function registriereKontoabgleichWerkzeuge(server: McpServer, akteur: Akteur) {
  server.registerTool(
    "lese_kontoauszug_ein",
    {
      title: "Kontoabgleich: Kontoauszug einlesen",
      description:
        "Liest einen Kontoauszug (CSV-Text der Bank, bis 1 MB) ein. Antwort: zahlen (umsaetze, gebucht, bekannt, pruefung, uebergangen, fehlerhaft) und hinweise (je versendeter Nebenkostenabrechnung, zu der gebuchte Vorauszahlungen nicht mehr passen; bitte dem Nutzer nennen) oder ergebnis spalten_zuordnen bzw. format_waehlen mit dem, was zu wählen ist.",
      inputSchema: z.strictObject(EINLESEN_FELDER),
      annotations: SCHREIBEN,
    },
    async (eingabe) => ausfuehren(() => leseKontoauszugEin(akteur, eingabe)),
  );
  server.registerTool(
    "bestaetige_kontoumsatz",
    {
      title: "Kontoabgleich: Vorschlag buchen",
      description: "Bucht einen offenen Umsatz nach dem Vorschlag der App oder mit einer anderen Zuordnung; mit merken=true merkt sich die App die Zuordnung.",
      inputSchema: z.strictObject({ id: umsatzId, ...BESTAETIGEN_FELDER }),
      annotations: SCHREIBEN,
    },
    async ({ id, ...eingabe }) => ausfuehren(() => bestaetigeKontoumsatzAussen(akteur, id as string, eingabe)),
  );
  server.registerTool(
    "verknuepfe_kontoumsatz",
    {
      title: "Kontoabgleich: mit vorhandener Buchung verknüpfen",
      description: "Verknüpft einen offenen Umsatz mit der vorhandenen, schon erfassten Buchung aus dem Vorschlag (vorhandeneBuchungen); bucht nichts neu.",
      inputSchema: z.strictObject({ id: umsatzId, ...VERKNUEPFEN_FELDER }),
      annotations: SCHREIBEN,
    },
    async ({ id, ...eingabe }) => ausfuehren(() => verknuepfeKontoumsatzAussen(akteur, id as string, eingabe)),
  );
  server.registerTool(
    "uebergehe_kontoumsatz",
    {
      title: "Kontoabgleich: nicht buchen",
      description: "Markiert einen offenen Umsatz als „nicht buchen“ (ohne Bezug zur Vermietung); mit regel künftig auch gleichartige Umsätze. Es bleibt nur ein Fingerabdruck.",
      inputSchema: z.strictObject({ id: umsatzId, ...UEBERGEHEN_FELDER }),
      annotations: SCHREIBEN,
    },
    async ({ id, ...eingabe }) => ausfuehren(() => uebergeheKontoumsatzAussen(akteur, id as string, eingabe)),
  );
  server.registerTool(
    "teile_kontoumsatz_auf",
    {
      title: "Kontoabgleich: auf mehrere Einheiten aufteilen",
      description:
        "Teilt einen offenen Umsatz auf mehrere Einheiten bzw. Wohnobjekte auf (je Zeile eine Buchung, alle mit dem Umsatz verknüpft), z. B. eine gemeinsame Grundsteuer-Lastschrift. nurPruefen=true bucht nichts und meldet je Zeile, ob schon gebucht.",
      inputSchema: z.strictObject({ id: umsatzId, ...AUFTEILEN_FELDER }),
      annotations: SCHREIBEN,
    },
    async ({ id, ...eingabe }) => ausfuehren(() => teileKontoumsatzAufAussen(akteur, id as string, eingabe)),
  );
}
