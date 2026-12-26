// Strom der Wohnung aus einer Anlage des Hauses im Mietvertrag (Paket „hausstrom“, Entscheidungen des Eigentümers vom 26.12.2026): wählbar, Standard
// aus. Reine Funktionen und feste Texte für Formular, Prüfung und Dienste.
//
// Regeln:
// 1. Aus: Der Haushaltsstrom des Angebots steckt nicht in der Vorauszahlung auf Betriebskosten, der Vertrag sagt nichts dazu.
// 2. An: Er steckt in der Vorauszahlung auf Betriebskosten (nie in der für Heizung und Warmwasser), und ein kurzer Absatz sagt das ohne Betrag.
//    Beispiel: kalt 120,00 €, Heizung 80,00 €, Strom 40,00 € → aus: 120,00 € + 80,00 €; an: 160,00 € + 80,00 €.
// 3. Schalter und Betrag ändern sich nur zusammen, über `schalteStrom`. Ohne Betrag im Angebot bleibt die Vorauszahlung, wie sie ist.
//
// Rechtsstand, gelesen am 26.12.2026 auf gesetze-im-internet.de:
// - §§ 1, 2 BetrKV: Strom der Wohnung steht nicht in der Aufstellung der Betriebskosten.
// - § 20a EnWG setzt den Wechsel des Lieferanten durch den Letztverbraucher voraus (Abs. 3: ohne zusätzliche Kosten), § 41 Abs. 1 Satz 2 Nr. 9 EnWG
//   verlangt Angaben dazu im Vertrag → letzter Satz des Absatzes.
// - § 42a Abs. 2 Satz 1 und 2 EnWG: Ein Mieterstromvertrag (Solaranlagen, § 21 Abs. 3 EEG) darf nicht Bestandteil eines Mietvertrags über Wohnraum
//   sein, sonst ist er nichtig; § 42b Abs. 4 Nr. 3 EnWG: entsprechend für den Gebäudestromnutzungsvertrag (§ 3 Nr. 53 EnWG: solare
//   Strahlungsenergie). Für andere Anlagen gibt es dort weder ein Verbot noch eine Erlaubnis.

import { centZuEingabe, leseEuro } from "@/lib/geld";
import type { Angaben } from "./angaben";

/** Risikohinweis am Schalter; bewusst zwei Sätze. */
export const STROM_RISIKO =
  "Der Text ist ein Muster der App und nicht anwaltlich geprüft. Strom der Wohnung ist keine Betriebskostenart nach der Betriebskostenverordnung, und der Mieter darf seinen Lieferanten frei wählen: Beanstandet er den Posten, können Sie auf den Kosten sitzen bleiben.";

/** Regel 3: setzt den Schalter und rechnet den Strombetrag in die Vorauszahlung hinein bzw. heraus. `stromCent`: Haushaltsstrom des Angebots, der in ihr fehlt. */
export function schalteStrom(a: Angaben, aktiv: boolean, stromCent: number | null | undefined): Angaben {
  if (a.strom.aktiv === aktiv) return a;
  const alt = leseEuro(a.betriebskosten.betrag);
  const neu = alt === null || !stromCent ? null : aktiv ? alt + stromCent : alt - stromCent;
  const betrag = neu === null ? a.betriebskosten.betrag : neu > 0 ? centZuEingabe(neu) : "";
  return { ...a, strom: { ...a.strom, aktiv }, betriebskosten: { ...a.betriebskosten, betrag } };
}

const SOLAR = /solar|photovolta|fotovolta|\bpv\b|\bpv-/i;

/** Wo die Regelung nicht geht: Feld und Grund; null = in Ordnung. Ohne Bezeichnung erkennt die App eine Solaranlage nicht. */
export function stromHindernis(a: Angaben): { feld: string; text: string } | null {
  if (!a.strom.aktiv) return null;
  if (SOLAR.test(a.strom.anlage)) {
    return { feld: "strom.anlage", text: "Strom aus einer Solaranlage darf nicht im Mietvertrag geregelt werden (§ 42a Abs. 2, § 42b Abs. 4 EnWG). Bitte den Schalter ausschalten und dafür einen eigenen Vertrag schließen." };
  }
  if (a.betriebskosten.art === "PAUSCHALE") {
    return { feld: "strom.aktiv", text: "Strom nach gemessenem Verbrauch geht nur mit einer Vorauszahlung, nicht mit einer Betriebskostenpauschale." };
  }
  return null;
}
