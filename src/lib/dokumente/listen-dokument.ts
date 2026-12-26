// Zeile der Dokumentenliste: der Eintrag und was nur diese Liste braucht (einfache Werte, für Client-Komponenten).

import type { DokumentEintrag } from "./eintrag";
import type { TitelVorschlag } from "./titel";

export interface ListenDokument extends DokumentEintrag {
  version: number;
  notiz: string | null;
  kiStatus: string;
  /** Schreiben einer Nebenkostenabrechnung in der Liste des Mietverhältnisses (liegt an der Abrechnung) */
  anAbrechnung: { id: string; jahr: number } | null;
  /** gesetzt, wenn der Titel nach Dateiname aussieht */
  titelVorschlag: TitelVorschlag | null;
  /** Paket „mailversand“: Versandvermerke als Text */
  versand?: string[];
}
