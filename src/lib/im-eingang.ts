// Uploads aus dem Mieter-Image liegen zuerst in dessen Eingangs-Ordner; der Dienst „mieter-dateien“ übernimmt sie nach wenigen Sekunden in die
// Ablage (Paket „ablage“). Was die Verwaltung bis dahin zeigt, wird aus `imEingang` und dem Zeitpunkt gerechnet, nicht gespeichert.

/** Danach gilt eine Übernahme als gescheitert (Dienst steht, Datei fehlt oder wurde abgelehnt). */
export const UEBERNAHME_FRIST_MS = 5 * 60 * 1000;

export const MELDUNG_IM_EINGANG = "Mindestens eine der Dateien wird gerade noch aus dem Mieterbereich übernommen. Bitte in einigen Sekunden erneut versuchen.";

/** Hinweis statt der Datei, solange sie noch nicht übernommen ist; sonst null. */
export function eingangHinweis(x: { imEingang: boolean; erstelltAm: Date }, jetzt: Date = new Date()): string | null {
  if (!x.imEingang) return null;
  return jetzt.getTime() - x.erstelltAm.getTime() < UEBERNAHME_FRIST_MS ? "wird übernommen, bitte gleich neu laden" : "konnte nicht übernommen werden, bitte erneut hochladen lassen";
}
