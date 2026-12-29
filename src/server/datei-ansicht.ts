// Name und Typ einer Datei für die Dateiansicht (Paket „dateiansicht“). Jede Art ruft die Dienstfunktion, die auch der Abruf der Datei
// nutzt: gleiche Rechte, aber ohne Inhalt und ohne Eintrag im AuditLog. Protokolliert wird genau der Abruf, der die Datei zeigt oder lädt.
// Hier die Arten der Verwaltung; die der Mieter stehen in datei-ansicht-mieter.ts (eigener Eingang, ohne Dienste der Verwaltung).

import type { DATEI_ARTEN } from "@/lib/datei-ansicht";
import type { Akteur } from "@/server/access/regeln";
import { angabenOder404, type AngabenLaden } from "@/server/datei-angaben";
import { auswertungPdfAngaben } from "@/server/dienste/auswertungen-pdf";
import { dokumentVorschauAngaben } from "@/server/dienste/dokument-vorschau";
import { dokumentDateiAngaben } from "@/server/dienste/dokumente";
import { eingangsDateiAngaben } from "@/server/dienste/eingang";
import { nachweisAngaben } from "@/server/dienste/interessenten-loeschen";
import { interessentSchreibenAngaben } from "@/server/dienste/interessenten-schreiben";
import { schadenFotoAngaben } from "@/server/dienste/schaeden-fotos";
import { uebergabeFotoAngaben } from "@/server/dienste/uebergabe-dateien";

const ANGABEN: Record<keyof (typeof DATEI_ARTEN)["verwaltung"], AngabenLaden> = {
  dokument: (a, [id]) => dokumentDateiAngaben(a, id),
  vorschau: (a, [id]) => dokumentVorschauAngaben(a, id),
  eingang: (a, [id]) => eingangsDateiAngaben(a, id),
  nachweis: (a, [id, nachweis]) => nachweisAngaben(a, id, nachweis),
  schreiben: (a, [id, schreiben]) => interessentSchreibenAngaben(a, id, schreiben),
  schadenfoto: (a, [id, foto]) => schadenFotoAngaben(a, id, foto),
  uebergabefoto: (a, [id, foto]) => uebergabeFotoAngaben(a, id, foto),
  auswertung: (a, teile) => auswertungPdfAngaben(a, teile),
};

/** Name und Typ; unbekannt, fremd oder nicht erlaubt → 404. `art` und `ids` sind vorher über `dateiAdressen` geprüft. */
export const ladeDateiAngaben = (akteur: Akteur, art: string, ids: readonly string[]) => angabenOder404(ANGABEN, akteur, art, ids);
