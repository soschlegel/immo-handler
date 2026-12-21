// Hinweis auf der Übersicht (Paket „kaufrechner“, Teil C – Wunsch des Eigentümers „Zusätzlich Hinweis auf der
// Startseite“): Warten E-Mail-Adressen eingeschränkter Personen auf Bestätigung, sieht der Administrator die Anzahl
// und einen Verweis auf Einstellungen › Automatik › Gmail. Nur ADMIN, nie bei 0.

export const BESTAETIGUNG_HREF = "/einstellungen/automatik#gmail";

export function bestaetigungsHinweis(anzahl: number, istAdmin: boolean): string | null {
  if (!istAdmin || anzahl <= 0) return null;
  return anzahl === 1
    ? "1 E-Mail-Adresse wartet auf Ihre Bestätigung, bevor sie für Ihr Postfach wirkt."
    : `${anzahl} E-Mail-Adressen warten auf Ihre Bestätigung, bevor sie für Ihr Postfach wirken.`;
}
