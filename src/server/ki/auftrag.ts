// Was das Modell tun soll (Paket „kauf2“): Anweisung, JSON-Schema der Antwort und kurze Aufforderung zum Dokument.
// Bisher gab es nur die Auswertung von Abrechnungen; seit „kauf2“ auch Exposé auslesen und Vergleichsmiete aus einem
// Mietspiegel. Was an Inhalt gesendet wird (Datei, Text, erkannter Text), regelt weiter `planeKiSenden`.

import { KI_ANWEISUNG, KI_JSON_SCHEMA } from "./ergebnis";

export interface KiAuftrag {
  /** Name des Schemas (OpenAI `json_schema.name`, nur [a-z_]) */
  name: string;
  /** Anweisung (System bzw. nach dem Dokument) */
  anweisung: string;
  schema: Readonly<Record<string, unknown>>;
  /** kurze Aufforderung nach dem Dokument */
  aufforderung: string;
}

export const ABRECHNUNG_AUFTRAG: KiAuftrag = {
  name: "abrechnung",
  anweisung: KI_ANWEISUNG,
  schema: KI_JSON_SCHEMA,
  aufforderung: "Werte dieses Dokument aus.",
};
