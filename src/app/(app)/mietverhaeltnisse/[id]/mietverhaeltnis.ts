// Gemeinsame Angaben für die Reiter des Mietverhältnisses (Paket „mietreiter“): Jede Reiter-Datei lädt nur, was sie zeigt. Das Mietkonto
// steht hier, weil „Mietzahlung erfassen“ im Kopf auf jedem Reiter den offenen Betrag vorbelegt.

import type { Akteur } from "@/server/access/regeln";
import type { OrtRechte } from "@/server/access/sicht";
import type { holeMietkonto } from "@/server/dienste/mietkonto";
import type { Herkunft } from "@/server/dienste/mietverhaeltnis-herkunft";
import type { holeMietverhaeltnis } from "@/server/dienste/mietverhaeltnisse";

export interface MvAngaben {
  akteur: Akteur;
  mv: Awaited<ReturnType<typeof holeMietverhaeltnis>>;
  rechte: OrtRechte;
  /** Web-Sitzung (nicht über Key) */
  mensch: boolean;
  heute: Date;
  mietkonto: Awaited<ReturnType<typeof holeMietkonto>>;
  /** Neuvermietung und Interessent, aus denen es entstand; null = keine, ohne Recht oder in der Ansicht ausgeblendet */
  herkunft: Herkunft | null;
  /** Die Schrittleiste der Neuvermietung steht darüber und nennt den Stand des Mietvertrags (Paket „gefuehrt“) */
  imWeg: boolean;
}
