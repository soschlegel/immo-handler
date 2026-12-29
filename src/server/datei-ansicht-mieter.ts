// Name und Typ einer Datei für die Dateiansicht der Mieter; Regeln wie in datei-ansicht.ts.

import type { DATEI_ARTEN } from "@/lib/datei-ansicht";
import type { Akteur } from "@/server/access/regeln";
import { angabenOder404, type AngabenLaden } from "@/server/datei-angaben";
import { meineDokumentDateiAngaben } from "@/server/dienste/mieterportal";
import { meinSchadenFotoAngaben } from "@/server/dienste/mieterportal-schaeden";
import { meinUebergabeFotoAngaben } from "@/server/dienste/mieterportal-uebergaben";

const ANGABEN: Record<keyof (typeof DATEI_ARTEN)["mieter"], AngabenLaden> = {
  dokument: (a, [id]) => meineDokumentDateiAngaben(a, id),
  schadenfoto: (a, [id, foto]) => meinSchadenFotoAngaben(a, id, foto),
  uebergabefoto: (a, [id, foto]) => meinUebergabeFotoAngaben(a, id, foto),
};

/** Name und Typ; unbekannt, fremd oder nicht erlaubt → 404. `art` und `ids` sind vorher über `dateiAdressen` geprüft. */
export const ladeMeineDateiAngaben = (akteur: Akteur, art: string, ids: readonly string[]) => angabenOder404(ANGABEN, akteur, art, ids);
