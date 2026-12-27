// Name und Typ einer Datei für die Dateiansicht (Paket „dateiansicht“). Jede Art ruft die Dienstfunktion, die auch der Abruf der Datei
// nutzt: gleiche Rechte, aber ohne Inhalt und ohne Eintrag im AuditLog. Protokolliert wird genau der Abruf, der die Datei zeigt oder lädt.

import { notFound } from "next/navigation";
import type { DATEI_ARTEN, DateiBereich } from "@/lib/datei-ansicht";
import { NichtGefundenFehler, VerbotenFehler } from "@/server/access/fehler";
import type { Akteur } from "@/server/access/regeln";
import { dokumentVorschauAngaben } from "@/server/dienste/dokument-vorschau";
import { dokumentDateiAngaben } from "@/server/dienste/dokumente";
import { eingangsDateiAngaben } from "@/server/dienste/eingang";
import { nachweisAngaben } from "@/server/dienste/interessenten-loeschen";
import { interessentSchreibenAngaben } from "@/server/dienste/interessenten-schreiben";
import { meineDokumentDateiAngaben } from "@/server/dienste/mieterportal";
import { meinSchadenFotoAngaben } from "@/server/dienste/mieterportal-schaeden";
import { meinUebergabeFotoAngaben } from "@/server/dienste/mieterportal-uebergaben";
import { schadenFotoAngaben } from "@/server/dienste/schaeden-fotos";
import { uebergabeFotoAngaben } from "@/server/dienste/uebergabe-dateien";

type Laden = (akteur: Akteur, ids: readonly string[]) => Promise<{ dateiname: string; mimeTyp: string }>;

const ANGABEN: { [B in DateiBereich]: Record<keyof (typeof DATEI_ARTEN)[B], Laden> } = {
  verwaltung: {
    dokument: (a, [id]) => dokumentDateiAngaben(a, id),
    vorschau: (a, [id]) => dokumentVorschauAngaben(a, id),
    eingang: (a, [id]) => eingangsDateiAngaben(a, id),
    nachweis: (a, [id, nachweis]) => nachweisAngaben(a, id, nachweis),
    schreiben: (a, [id, schreiben]) => interessentSchreibenAngaben(a, id, schreiben),
    schadenfoto: (a, [id, foto]) => schadenFotoAngaben(a, id, foto),
    uebergabefoto: (a, [id, foto]) => uebergabeFotoAngaben(a, id, foto),
  },
  mieter: {
    dokument: (a, [id]) => meineDokumentDateiAngaben(a, id),
    schadenfoto: (a, [id, foto]) => meinSchadenFotoAngaben(a, id, foto),
    uebergabefoto: (a, [id, foto]) => meinUebergabeFotoAngaben(a, id, foto),
  },
};

/** Name und Typ; unbekannt, fremd oder nicht erlaubt → 404. `art` und `ids` sind vorher über `dateiAdressen` geprüft. */
export async function ladeDateiAngaben(akteur: Akteur, bereich: DateiBereich, art: string, ids: readonly string[]) {
  try {
    const { dateiname, mimeTyp } = await (ANGABEN[bereich] as Record<string, Laden>)[art](akteur, ids);
    return { dateiname, mimeTyp };
  } catch (fehler) {
    if (fehler instanceof NichtGefundenFehler || fehler instanceof VerbotenFehler) notFound();
    throw fehler;
  }
}
