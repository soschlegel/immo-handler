// Namen der Felder des Mietvertragsformulars zu ihrem Pfad (Paket „wegweiser“), für die Liste „Es fehlen noch …“. Die Beschriftung im Formular hängt
// oft am Abschnitt („Name“, „Betrag“); hier steht sie so, dass sie für sich verständlich ist. Der Test prüft, dass jede Pflichtangabe einen
// Namen hat.

import type { Angaben } from "./angaben";

const NAMEN: Record<string, string> = {
  "vermieter.name": "Vermieter: Name oder Firma",
  "vermieter.anschrift": "Vermieter: Anschrift",
  "vermieter.email": "Vermieter: E-Mail",
  mieter: "Mieter",
  "mietsache.artText": "Art der Mietsache",
  "mietsache.bezeichnung": "Bezeichnung der Wohnung",
  "mietsache.strasse": "Straße und Hausnummer der Wohnung",
  "mietsache.plz": "PLZ der Wohnung",
  "mietsache.ort": "Ort der Wohnung",
  "mietsache.wohnflaeche": "Wohnfläche",
  "mietsache.zimmer": "Zimmer",
  "mietsache.personen": "Personen bei Einzug",
  "mietsache.raeumeText": "Nähere Angaben zu den Räumen",
  "haus.grundstueckText": "Mitvermieteter Teil des Grundstücks",
  "haus.grundstueckFlaeche": "Grundstücksfläche",
  "mietzeit.beginn": "Beginn der Mietzeit",
  "mietzeit.ende": "Ende der Mietzeit",
  "mietzeit.verzichtBis": "Kündigungsverzicht: frühestens wirksam zum",
  "mietzeit.grund": "Befristungsgrund",
  "mietzeit.grundText": "Beschreibung des Befristungsgrunds",
  "miete.grundmiete": "Grundmiete",
  "miete.vormiete": "Vormiete",
  "miete.ausnahme": "Ausnahme von der Mietpreisbremse",
  "miete.staffeln": "Staffeln der Miete",
  "betriebskosten.betrag": "Vorauszahlung auf Betriebskosten",
  "betriebskosten.heizBetrag": "Vorauszahlung Heizung und Warmwasser",
  "betriebskosten.heizung": "Heizung und Warmwasser",
  "betriebskosten.schluessel": "Umlageschlüssel",
  "betriebskosten.jeKostenart": "Umlageschlüssel je Kostenart",
  "strom.aktiv": "Strom der Wohnung",
  "strom.anlage": "Anlage für den Strom der Wohnung",
  "zahlung.iban": "IBAN für die Miete",
  "zahlung.inhaber": "Kontoinhaber",
  "kaution.betrag": "Kaution",
  "zustand.art": "Zustand bei Übergabe",
  "zustand.beschreibung": "Beschreibung des Zustands",
  schoenheitsreparaturen: "Schönheitsreparaturen",
  "kleinreparaturen.einzel": "Kleinreparaturen: Grenze je Reparatur",
  "kleinreparaturen.jahr": "Kleinreparaturen: Grenze je Kalenderjahr",
  "anlagen.energieausweisDatum": "Datum des Energieausweises",
  "abschluss.datum": "Datum des Vertrags",
};

const TEIL: Record<string, string> = { name: "Name", anschrift: "Anschrift", email: "E-Mail", telefon: "Telefon", geburtsdatum: "Geburtsdatum" };

/** Name des Felds oder null, wenn es keinen gibt (dann hilft nur die Markierung am Feld). */
export function feldName(pfad: string, a: Angaben): string | null {
  if (Object.hasOwn(NAMEN, pfad)) return NAMEN[pfad];
  const [bereich, zweiter, dritter, vierter] = pfad.split(".");
  if (bereich === "mieter" && TEIL[dritter]) return `Mieter ${Number(zweiter) + 1}: ${TEIL[dritter]}`;
  if (bereich === "weitereVermieter" && TEIL[dritter]) return `Vermieter ${Number(zweiter) + 2}: ${TEIL[dritter]}`;
  if (pfad.startsWith("miete.staffeln.")) return `Staffel ${Number(dritter) + 1}: ${vierter === "ab" ? "Beginn" : "Grundmiete"}`;
  if (pfad.startsWith("mietsache.schluessel.")) {
    const art = a.mietsache.schluessel[Number(dritter)]?.art.trim();
    return vierter === "anzahl" ? `Anzahl der Schlüssel${art ? ` „${art}“` : ` in Zeile ${Number(dritter) + 1}`}` : `Schlüssel ${Number(dritter) + 1}: Art`;
  }
  return null;
}
