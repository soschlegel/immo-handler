// „Mietangebot zur Vorlage“ (Paket „neuvermietung“): was ein Interessent bei einer öffentlichen Stelle vorlegt, BEVOR ein Vertrag besteht.
// Reine Funktion; gesetzt wird es in src/server/pdf/mietangebot.ts.
//
// Hintergrund (Gesetze im Internet, nachgelesen am 26.12.2026):
// - § 22 Abs. 4 SGB II: Vor Abschluss eines Vertrags über eine neue Unterkunft soll die Zusicherung des kommunalen Trägers eingeholt werden.
// - § 22 Abs. 1 SGB II nennt Unterkunft und Heizung getrennt; § 22 Abs. 6 SGB II: Mietkaution bei vorheriger Zusicherung.
// - § 20 Abs. 1 SGB II: Haushaltsenergie ohne die Anteile für Heizung und Warmwasser gehört zum Regelbedarf, also nicht zur Unterkunft.
// - § 35a Abs. 2 SGB XII: Vor Vertragsschluss ist der Träger über die maßgeblichen Umstände in Kenntnis zu setzen.
// Die App berät nicht rechtlich und sagt nichts darüber, ob eine Stelle zustimmt. Fehlende Angaben entfallen, nichts wird geraten.

import { formatiereDatum } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { ortAus } from "@/lib/schreiben/brief";
import { bruttokaltmieteCent, gesamtmieteCent, type AngebotWerte } from "@/lib/neuvermietung/angebot";

// 1.1 (Paket „hausstrom“): Regelt der Vertrag den Strom der Wohnung, steht er in den kalten Nebenkosten mit Anmerkung; sonst wortgleich zu 1.0.
// 1.2 (0.2.108): Vor dem Datum steht der Ort aus der Anschrift des Vermieters.
export const MIETANGEBOT_VORLAGE = { version: "1.2", stand: "27.12.2026" };
export const MIETANGEBOT_TITEL = "Mietangebot";
export const MIETANGEBOT_UNTERZEILE = "zur Vorlage bei einer Stelle, die die Miete übernehmen soll (zum Beispiel Jobcenter oder Sozialamt)";
/** Vorschlag im Dialog */
export const MIETANGEBOT_TAGE = 14;

export interface MietangebotDaten {
  vermieter: { name: string; anschrift: string }[];
  mietsache: { art: string; strasse: string; plz: string; ort: string; bezeichnung: string };
  /** Dezimalzahl mit Punkt, wie aus der Datenbank */
  wohnflaecheQm: string | null;
  zimmer: string | null;
  baujahr: number | null;
  /** wesentlicher Energieträger der Heizung laut Energieausweis */
  energietraeger: string | null;
  angebot: AngebotWerte & { kaltmieteCent: number; aufteilungPruefen: boolean };
  /** Die Vertragsbedingungen zählen den Strom der Wohnung zur Vorauszahlung auf Betriebskosten (Paket „hausstrom“) */
  stromInNebenkosten?: boolean;
  interessenten: string[];
  erwachsene: number | null;
  kinder: number | null;
  datum: Date;
  gueltigBis: Date | null;
}

const zeilen = (l: readonly [string, string | null | false][]) => l.filter((z): z is [string, string] => !!z[1]);
const euro = (c: number | null) => (c === null ? null : euroText(c));
const dezimal = (w: string | null) => w && w.replace(".", ",");

export function personenText(erwachsene: number | null, kinder: number | null): string | null {
  if (erwachsene === null && kinder === null) return null;
  return [erwachsene !== null && `${erwachsene} ${erwachsene === 1 ? "Erwachsener" : "Erwachsene"}`, kinder !== null && kinder > 0 && `${kinder} ${kinder === 1 ? "Kind" : "Kinder"}`].filter(Boolean).join(", ") || null;
}

/** Tabellen und Sätze des Mietangebots. */
export function mietangebot(d: MietangebotDaten) {
  const a = d.angebot;
  const gesamt = gesamtmieteCent(a);
  const mitStrom = d.stromInNebenkosten === true && a.kalteNebenkostenCent !== null;
  const strom = a.haushaltsstromCent || null;
  return {
    parteien: zeilen([
      ["Vermieter", d.vermieter.map((v) => `${v.name}, ${v.anschrift.replace(/\s*\n\s*/g, ", ")}`).join("\n")],
      [d.interessenten.length > 1 ? "Mietinteressenten" : "Mietinteressent", d.interessenten.join(", ")],
      ["Einziehende Personen", personenText(d.erwachsene, d.kinder)],
    ]),
    mietsache: zeilen([
      ["Mietsache", `${d.mietsache.art} ${d.mietsache.bezeichnung}, ${d.mietsache.strasse}, ${d.mietsache.plz} ${d.mietsache.ort}`],
      ["Wohnfläche", d.wohnflaecheQm && `${dezimal(d.wohnflaecheQm)} m²`],
      ["Zimmer", dezimal(d.zimmer)],
      ["Baujahr", d.baujahr === null ? null : String(d.baujahr)],
      ["Energieträger der Heizung", d.energietraeger],
      ["Frühester Einzug", a.freiAb ? formatiereDatum(a.freiAb) : "nach Vereinbarung"],
    ]),
    miete: zeilen([
      ["Kaltmiete im Monat", euroText(a.kaltmieteCent)],
      // Ungeprüfte Aufteilung: Es bleibt offen, ob Heizkosten darin stecken; das Angebot behauptet dann nichts.
      [a.aufteilungPruefen ? "Nebenkosten im Monat (Vorauszahlung)" : "Kalte Nebenkosten im Monat (Vorauszahlung)", euro(mitStrom ? a.kalteNebenkostenCent! + (strom ?? 0) : a.kalteNebenkostenCent)],
      ["Darin enthalten: Strom der Wohnung", mitStrom && (strom ? `rund ${euroText(strom)} im Monat` : "Betrag nicht angegeben")],
      // Ohne Strombetrag ist die Bruttokaltmiete ohne Strom nicht bekannt.
      mitStrom
        ? ["Bruttokaltmiete im Monat (Kaltmiete und kalte Nebenkosten, ohne Strom)", strom !== null && euro(bruttokaltmieteCent(a))]
        : ["Bruttokaltmiete im Monat (Kaltmiete und kalte Nebenkosten)", euro(bruttokaltmieteCent(a))],
      ["Heizung und Warmwasser im Monat (Vorauszahlung)", euro(a.heizkostenCent)],
      ["Haushaltsstrom im Monat (Vorauszahlung; nicht Teil der Kosten der Unterkunft und Heizung)", !mitStrom && euro(a.haushaltsstromCent)],
      ["Gesamtbetrag im Monat", euro(gesamt)],
      ["Kaution", euro(a.kautionCent)],
    ]),
    saetze: [
      "Dieses Mietangebot ist unverbindlich. Ein Mietvertrag kommt erst zustande, wenn beide Seiten einen Vertrag unterschrieben haben.",
      ...(d.gueltigBis ? [`Die genannten Bedingungen gelten bis zum ${formatiereDatum(d.gueltigBis)}.`] : []),
    ],
    // Ort der Anschrift des ersten Vermieters (endet sie auf „PLZ Ort“), sonst nur das Datum
    datum: [d.vermieter[0] ? ortAus(d.vermieter[0].anschrift) : null, formatiereDatum(d.datum)].filter(Boolean).join(", "),
    unterschrift: d.vermieter.map((v) => v.name).join(", "),
  };
}
