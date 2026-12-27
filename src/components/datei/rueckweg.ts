// Merkt, dass die Dateiansicht über einen Link der App geöffnet wurde (dann gibt es sicher einen Schritt zurück). Nur im Speicher der
// Seite: Nach dem Neuladen gilt der Verlauf des Browsers, sonst das Ersatzziel der Datei.

let ueberLink = false;

export function merkeWegInAnsicht(): void {
  ueberLink = true;
}

export const kamUeberLink = () => ueberLink;
