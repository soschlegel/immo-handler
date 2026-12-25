// Setzt die Niederschrift der Selbstauskunft (src/lib/interessenten/selbstauskunft.ts) als PDF (Paket „interessenten“): sachliche
// Aufstellung von Frage und Antwort mit Kopfzeile und Seitenzahl, kein Brief und ohne Unterschrift.

import { SELBSTAUSKUNFT_VORLAGE, type Niederschrift } from "@/lib/interessenten/selbstauskunft";
import { PdfSatz } from "./satz";

export async function selbstauskunftPdf(n: Niederschrift): Promise<Buffer> {
  const satz = new PdfSatz({ titel: n.titel, kopfzeile: n.titel, seiteOben: true, thema: "Selbstauskunft", stichwoerter: `Selbstauskunft, Vorlage ${SELBSTAUSKUNFT_VORLAGE.version}, Stand ${SELBSTAUSKUNFT_VORLAGE.stand}` });
  satz.titel(n.titel);
  satz.absatz(n.einleitung, { ausrichtung: "left" });
  for (const a of n.abschnitte) {
    satz.ueberschrift(a.titel, { folgeZeilen: 4 });
    if (a.hinweis) satz.absatz(a.hinweis, { ausrichtung: "left", groesse: 8.3 });
    satz.tabelle({ spalten: [{ anteil: 62 }, { anteil: 38, fett: true }], zeilen: a.zeilen, kopf: false });
    satz.abstand(8);
  }
  return satz.alsBuffer();
}
