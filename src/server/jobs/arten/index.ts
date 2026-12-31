// Meldet alle Job-Arten an. Neue Pakete ergänzen hier ihre Arten.

import { registriereJobArt } from "../registry";
import { JOB_DATEI_AUFRAEUMEN, JOB_EXPOSE_AUSLESEN, JOB_KI_AUSWERTUNG, JOB_SANIERUNG_VORSCHLAG, JOB_TEXT_AUSLESEN, JOB_TEXTERKENNUNG, JOB_VERGLEICHSMIETE, JOB_WEG_PRUEFUNG } from "../warteschlange";
import { exposeAuslesen, vergleichsmieteVorschlagen } from "./auslesen";
import { dateiAufraeumen } from "./datei";
import { kiAuswertung, textAuslesen } from "./dokumente";
import { sanierungVorschlagen, wegPruefen } from "./sanierung";
import { eingangAufraeumen, JOB_EINGANG_AUFRAEUMEN } from "./eingang";
import { gmailAbruf, JOB_GMAIL_ABRUF } from "./gmail";
import { texterkennung } from "./texterkennung";
import { JOB_WARTUNG, wartung } from "./wartung";
import { erinnerungen, JOB_ERINNERUNGEN } from "./erinnerungen";
import { JOB_KONTOABGLEICH_NEU } from "@/server/kontoabgleich/neu-bewerten";
import { kontoabgleichNeu } from "./kontoabgleich";

export function registriereAlleJobArten(): void {
  registriereJobArt(JOB_TEXT_AUSLESEN, textAuslesen);
  registriereJobArt(JOB_KI_AUSWERTUNG, kiAuswertung);
  registriereJobArt(JOB_GMAIL_ABRUF, gmailAbruf);
  registriereJobArt(JOB_EINGANG_AUFRAEUMEN, eingangAufraeumen);
  registriereJobArt(JOB_TEXTERKENNUNG, texterkennung);
  registriereJobArt(JOB_EXPOSE_AUSLESEN, exposeAuslesen);
  registriereJobArt(JOB_VERGLEICHSMIETE, vergleichsmieteVorschlagen);
  registriereJobArt(JOB_SANIERUNG_VORSCHLAG, sanierungVorschlagen);
  registriereJobArt(JOB_WEG_PRUEFUNG, wegPruefen);
  registriereJobArt(JOB_WARTUNG, wartung);
  registriereJobArt(JOB_ERINNERUNGEN, erinnerungen);
  registriereJobArt(JOB_DATEI_AUFRAEUMEN, dateiAufraeumen);
  registriereJobArt(JOB_KONTOABGLEICH_NEU, kontoabgleichNeu);
}
