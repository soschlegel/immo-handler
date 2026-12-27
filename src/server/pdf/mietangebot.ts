// Setzt das Mietangebot (src/lib/schreiben/mietangebot.ts) als PDF (Paket „neuvermietung“): eine Seite zum Vorlegen, wie die
// Wohnungsgeberbestätigung eine Bescheinigung und kein Brief. Version und Stand der Vorlage stehen nur in den Angaben des Dokuments.

import { mietangebot, MIETANGEBOT_TITEL, MIETANGEBOT_UNTERZEILE, MIETANGEBOT_VORLAGE, type MietangebotDaten } from "@/lib/schreiben/mietangebot";
import { PdfSatz } from "./satz";
import { UNTERSCHRIFT_MASSE } from "./satz-typen";

export async function mietangebotPdf(d: MietangebotDaten, o: { unterschrift?: Uint8Array } = {}): Promise<Buffer> {
  const a = mietangebot(d);
  const satz = new PdfSatz({ titel: MIETANGEBOT_TITEL, kopfzeile: MIETANGEBOT_TITEL, seiteOben: true, thema: MIETANGEBOT_TITEL, stichwoerter: `${MIETANGEBOT_TITEL}, Vorlage ${MIETANGEBOT_VORLAGE.version}, Stand ${MIETANGEBOT_VORLAGE.stand}` });
  satz.titel(MIETANGEBOT_TITEL, MIETANGEBOT_UNTERZEILE);
  satz.abstand(6);
  const links = [{ anteil: 40, fett: true }, { anteil: 60 }];
  satz.tabelle({ spalten: links, zeilen: a.parteien, kopf: false, groesse: 10.5 });
  satz.abstand(10);
  satz.tabelle({ spalten: links, zeilen: a.mietsache, kopf: false, groesse: 10.5 });
  satz.abstand(10);
  satz.tabelle({ spalten: [{ anteil: 70, fett: true }, { anteil: 30, ausrichtung: "right" }], zeilen: a.miete, kopf: false, groesse: 10.5 });
  satz.abstand(12);
  for (const s of a.saetze) satz.absatz(s, { ausrichtung: "left", groesse: 10.5 });
  satz.abstand(14);
  satz.unterschriften(
    [
      { beschriftung: "Ort, Datum", vorbelegt: a.datum },
      { beschriftung: "Unterschrift des Vermieters", name: a.unterschrift, bild: o.unterschrift, bildMax: UNTERSCHRIFT_MASSE },
    ],
    { hoehe: 56 },
  );
  return satz.alsBuffer();
}
