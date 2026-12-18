import type { AufrufEndpunkt } from "./endpunkt";

export interface KiDatei {
  inhalt: Buffer;
  mimeTyp: string;
  /** Ausgelesener Text des Dokuments (für Endpunkte, die keine Dateien lesen); null, wenn keiner da ist. */
  text: string | null;
}

/** Schickt die Datei an das Modell und gibt die rohe, noch ungeprüfte JSON-Antwort zurück. */
export type KiAufruf = (datei: KiDatei, endpunkt: AufrufEndpunkt) => Promise<unknown>;
