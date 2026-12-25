// Setzt die Wohnungsgeberbestätigung (src/lib/wohnungsgeber/angaben.ts) als PDF (Paket „interessenten“): eine Bescheinigung für die
// Meldebehörde, kein Brief an den Mieter. Eine Seite, große Schrift, jede Angabe in einer eigenen Zeile. Version und Stand der Vorlage
// stehen nur in den Angaben des Dokuments.

import { wgbFelder, wgbOrtDatum, WGB_SATZ, WGB_TITEL, WGB_VORLAGE, type WgbDaten } from "@/lib/wohnungsgeber/angaben";
import { PdfSatz } from "./satz";

export async function wohnungsgeberbestaetigungPdf(d: WgbDaten): Promise<Buffer> {
  const satz = new PdfSatz({ titel: WGB_TITEL, kopfzeile: "", seiteOben: true, nummeriert: false, thema: WGB_TITEL, stichwoerter: `${WGB_TITEL}, Vorlage ${WGB_VORLAGE.version}, Stand ${WGB_VORLAGE.stand}` });
  satz.titel(WGB_TITEL, "nach § 19 des Bundesmeldegesetzes – Einzug");
  satz.abstand(10);
  satz.tabelle({
    spalten: [{ anteil: 40, fett: true }, { anteil: 60 }],
    zeilen: [["Art", "Einzug"], ...wgbFelder(d).map((f) => [f.titel, f.wert])],
    kopf: false,
    groesse: 11,
  });
  satz.abstand(14);
  satz.absatz(WGB_SATZ, { ausrichtung: "left", groesse: 11 });
  satz.abstand(18);
  satz.unterschriften(
    [
      { beschriftung: "Ort, Datum", vorbelegt: wgbOrtDatum(d) },
      { beschriftung: d.beauftragt ? "Unterschrift der vom Wohnungsgeber beauftragten Person" : "Unterschrift des Wohnungsgebers", name: d.beauftragt ?? d.wohnungsgeber.map((w) => w.name).join(", ") },
    ],
    { hoehe: 56 },
  );
  return satz.alsBuffer();
}
