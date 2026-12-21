import type { TextQuelle } from "@/lib/texterkennung";
import type { KiAuftrag } from "./auftrag";
import type { AufrufEndpunkt } from "./endpunkt";

export interface KiDatei {
  inhalt: Buffer;
  mimeTyp: string;
  /** Ausgelesener Text des Dokuments (für Endpunkte, die keine Dateien lesen); null, wenn keiner da ist. */
  text: string | null;
  /** Herkunft des Texts; TEXTERKENNUNG: per OCR gelesen, kann Fehler enthalten (fehlt = Auszug). */
  textQuelle?: TextQuelle | null;
}

/**
 * Schickt die Datei an das Modell und gibt die rohe, noch ungeprüfte JSON-Antwort zurück. Ohne Auftrag: Auswertung
 * einer Abrechnung (bisheriges Verhalten); Paket „kauf2“: Exposé auslesen, Vergleichsmiete aus einem Mietspiegel.
 */
export type KiAufruf = (datei: KiDatei, endpunkt: AufrufEndpunkt, auftrag?: KiAuftrag) => Promise<unknown>;
