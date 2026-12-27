// Übergabe des Unterschriftsbilds an die Dienste, die Schreiben erzeugen (Paket „unterschrift“). Nur Typen: Die Dienste kennen den Einsetzer
// allein über diese Schnittstelle und laden seinen Code nicht. Bauen kann ihn nur `unterschriftEinsetzer`
// (src/server/dienste/unterschrift-einsetzen.ts), und das rufen nur die Server Actions auf – REST, MCP und Worker haben keinen Weg dorthin.

import type { Tx } from "@/server/db";
import type { SchreibenArt } from "@/lib/unterschrift/arten";

export interface EingesetzteUnterschrift {
  /** PNG für den Satz des PDFs */
  bild: Uint8Array;
  /** für den Eintrag „exportieren“ des Schreibens im AuditLog */
  vermerk: { unterschriftsbild: true; unterschriftVonEigentuemerId: string };
  /** Vermerk am Schreiben und Eintrag beim Unterschriftsbild, in der Transaktion des Schreibens */
  halteFest(tx: Tx, ziel: { dokumentId: string } | { interessentSchreibenId: string }): Promise<void>;
}

export interface UnterschriftEinsetzer {
  /** Prüft und lädt das Bild für dieses Schreiben. Geht es nicht, scheitert der Aufruf – nie still ohne Bild. `vermieter` wie im Schreiben. */
  lade(art: SchreibenArt, vermieter: readonly { id: string }[]): Promise<EingesetzteUnterschrift>;
}
