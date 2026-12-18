// Wo Dokumente und Kontakte für Mieter freigegeben werden dürfen (Paket „Mieterzugang“). Reine Funktionen.

import type { OrtArt } from "./dokument-ort";

export const MELDUNG_FREIGABE_DOKUMENT =
  "Für Mieter freigeben lassen sich nur Dokumente am Mietverhältnis, an einer Nebenkostenabrechnung oder am Wohnobjekt.";
export const MELDUNG_FREIGABE_KONTAKT = "Für Mieter freigeben lassen sich nur Kontakte am Wohnobjekt.";

/**
 * Freigabe eines Dokuments für Mieter: am Mietverhältnis, an einer NEBENKOSTEN-Abrechnung und am Wohnobjekt
 * (dort für alle Mieter des Objekts). Nie an der Wohnung (Kaufunterlagen) oder einer HAUSGELD-Abrechnung.
 */
export function dokumentFreigabeErlaubt(ort: OrtArt | null, abrechnungsArt?: string | null): boolean {
  switch (ort) {
    case "mietverhaeltnis":
    case "wohnobjekt":
      return true;
    case "abrechnung":
      return abrechnungsArt === "NEBENKOSTEN";
    default:
      return false;
  }
}

/** Freigabe eines Kontakts für Mieter: nur am Wohnobjekt. */
export function kontaktFreigabeErlaubt(ort: "wohnobjekt" | "mietverhaeltnis"): boolean {
  return ort === "wohnobjekt";
}

/** Bezeichnung des Schalters je Ort. */
export function freigabeBezeichnung(ort: OrtArt | null): string {
  return ort === "wohnobjekt" ? "für alle Mieter des Objekts" : "für Mieter";
}
