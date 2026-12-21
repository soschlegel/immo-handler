// Meldet alle Job-Arten an. Neue Pakete ergänzen hier ihre Arten.

import { registriereJobArt } from "../registry";
import { JOB_EXPOSE_AUSLESEN, JOB_KI_AUSWERTUNG, JOB_TEXT_AUSLESEN, JOB_TEXTERKENNUNG, JOB_VERGLEICHSMIETE } from "../warteschlange";
import { exposeAuslesen, vergleichsmieteVorschlagen } from "./auslesen";
import { kiAuswertung, textAuslesen } from "./dokumente";
import { eingangAufraeumen, JOB_EINGANG_AUFRAEUMEN } from "./eingang";
import { gmailAbruf, JOB_GMAIL_ABRUF } from "./gmail";
import { texterkennung } from "./texterkennung";

export function registriereAlleJobArten(): void {
  registriereJobArt(JOB_TEXT_AUSLESEN, textAuslesen);
  registriereJobArt(JOB_KI_AUSWERTUNG, kiAuswertung);
  registriereJobArt(JOB_GMAIL_ABRUF, gmailAbruf);
  registriereJobArt(JOB_EINGANG_AUFRAEUMEN, eingangAufraeumen);
  registriereJobArt(JOB_TEXTERKENNUNG, texterkennung);
  registriereJobArt(JOB_EXPOSE_AUSLESEN, exposeAuslesen);
  registriereJobArt(JOB_VERGLEICHSMIETE, vergleichsmieteVorschlagen);
}
