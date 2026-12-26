// Ausgang eines Versands (Paket „mailversand“), für beide Wege gleich. „unklar“ heißt: Die Nachricht war vollständig übergeben, aber die
// Bestätigung kam nicht an – sie kann draußen sein, deshalb nie von selbst ein zweiter Versuch. Texte sind fest; Meldungen des Servers
// gehen verdeckt ins Server-Log.

export type MailAusgang =
  | { art: "gesendet"; gmailId: string | null; abgelehnt: string[] }
  | { art: "fehlgeschlagen"; meldung: string }
  | { art: "unklar" };

export const MELDUNG_UNKLAR = "Der Server hat den Empfang nicht bestätigt. Die E-Mail kann trotzdem hinausgegangen sein – bitte im Postfach des Absenders oder beim Empfänger nachsehen.";
