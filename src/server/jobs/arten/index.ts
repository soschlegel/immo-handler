// Meldet alle Job-Arten an. Neue Pakete ergänzen hier ihre Arten.

import { registriereJobArt } from "../registry";
import { JOB_KI_AUSWERTUNG, JOB_TEXT_AUSLESEN } from "../warteschlange";
import { kiAuswertung, textAuslesen } from "./dokumente";

export function registriereAlleJobArten(): void {
  registriereJobArt(JOB_TEXT_AUSLESEN, textAuslesen);
  registriereJobArt(JOB_KI_AUSWERTUNG, kiAuswertung);
}
