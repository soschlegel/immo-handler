// Merkt, dass die Dateiansicht über einen Link der App geöffnet wurde (dann gibt es sicher einen Schritt zurück). Nur im Speicher der
// Seite: Nach dem Neuladen gilt der Verlauf des Browsers, sonst das Ersatzziel der Datei.

let ueberLink = false;

export function merkeWegInAnsicht(): void {
  ueberLink = true;
}

export const kamUeberLink = () => ueberLink;

/** Datei, die der Nutzer gerade erzeugt hat und sehen will (Paket „luecken“). */
let geradeErzeugt: string | null = null;

/** Vor dem Wechsel in die Ansicht: Wo der Browser das PDF nicht einbettet, geht es dort ohne weiteren Tipp auf (`PdfAnzeige`). */
export function merkeGeradeErzeugt(api: string): void {
  geradeErzeugt = api;
}

/** Gilt genau einmal: Wer aus dem PDF zurückkommt, steht in der Ansicht mit ihren Knöpfen. */
export function nimmGeradeErzeugt(api: string): boolean {
  const treffer = geradeErzeugt === api;
  geradeErzeugt = null;
  return treffer;
}
