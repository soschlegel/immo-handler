// Besichtigung aufnehmen (Paket „kauf3“): nur ein Mensch ab EDITOR über die Web-Sitzung (Muster Übergabeprotokoll).

import { VerbotenFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";

export const MELDUNG_NUR_MENSCH = "Eine Besichtigung nimmt ein Mensch in der Web-Oberfläche auf; Assistenten lesen sie nur.";

export function verlangeAufnahme(akteur: Akteur): void {
  verlangeSchreiben(akteur);
  if (akteur.art !== "sitzung") throw new VerbotenFehler(MELDUNG_NUR_MENSCH);
}
