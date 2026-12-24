// Überleitung von der Jahresmappe zum Steuer-Report (Paket „steuer2“). Beide nennen für dasselbe Jahr verschiedene Summen:
// Die Mappe zählt jede Buchung voll, der Report rechnet (Selbstnutzung, Verteilung, Abschreibung, Rücklage). Für den
// Steuerberater gilt eine Summe – die des Reports; diese Aufstellung erklärt den Unterschied Schritt für Schritt in Zahlen.
// Reine Funktion über den fertigen Ergebnissen beider Rechnungen; sie rechnet keine Regel nach.
//
// Regeln:
// 1. Anfang: Summen der Mappe (Sicht „steuerlich“, alle Einträge, gleicher Bereich, gleicher Eigentümer). Ende: Summe
//    Einnahmen und Summe Werbungskosten der Gliederung des Reports. Jeder Schritt ändert Einnahmen und/oder Ausgaben:
//    a) Buchungen ohne „steuerrelevant“ (z. B. Tilgung) fallen weg → Zwischensumme „steuerrelevante Buchungen“.
//    b) Verteilter Erhaltungsaufwand (§ 82b EStDV): Teile späterer Jahre fallen weg.
//    c) Selbstnutzung: der Teil der Ausgaben, der auf selbst genutzte Tage entfällt, fällt weg.
//    d) Umgliederung: Erstattungen stehen im Report auf der Seite, zu der sie gehören (Hausgeld-Guthaben mindert die
//       Werbungskosten, Erstattung an Mieter mindert die Umlagen). Beide Seiten sinken gleich, der Überschuss bleibt.
//    e) Ohne Buchung dazu: erfasste Grundsteuer, Teile aus Vorjahren, Rücklage, Abschreibungen (getrennt).
// 2. Schritte ohne Betrag fehlen. Was sich so nicht erklären lässt, steht als eigene Zeile „nicht erklärte Abweichung“ –
//    nie stillschweigend; die Tests verlangen, dass sie nicht vorkommt.
// Beispiel: Ausgaben laut Mappe 4.210,00 €, davon Selbstnutzung 310,00 € → steuerlich angesetzt 3.900,00 €.

import { euroText } from "@/lib/geld";
import type { SteuerReport } from "@/lib/steuer-report";
import { RUBRIK_SEITE, rubrikVon } from "./rubriken";
import type { ZusatzArt } from "./zusatz";

export interface MappenSumme {
  einnahmenCent: number;
  ausgabenCent: number;
  steuerrelevantEinnahmenCent: number;
  steuerrelevantAusgabenCent: number;
}

export type UeberleitungSchluessel =
  | "mappe"
  | "nichtSteuerrelevant"
  | "steuerrelevant"
  | "verteilung"
  | "selbstnutzung"
  | "umgliederung"
  | "grundsteuer"
  | ZusatzArt
  | "unerklaert"
  | "report";

export interface UeberleitungZeile {
  schluessel: UeberleitungSchluessel;
  art: "summe" | "schritt";
  text: string;
  /** bei Schritten die Änderung, bei Summen der Stand */
  einnahmenCent: number;
  ausgabenCent: number;
  /** welche Orte es betrifft, z. B. „Sonnenhang · Haus: 310,00 €“ */
  einzeln: string[];
}

const ZUSATZ: readonly { art: ZusatzArt; text: string }[] = [
  { art: "verteilt", text: "Teile verteilter Erhaltungsaufwendungen aus Vorjahren (§ 82b EStDV)" },
  { art: "ruecklageZufuehrung", text: "Zuführung zur Erhaltungsrücklage (im Hausgeld enthalten, nicht abziehbar)" },
  { art: "ruecklageEntnahme", text: "Aus der Erhaltungsrücklage bezahlte Maßnahmen" },
  { art: "afa", text: "Abschreibung Gebäude" },
  { art: "afaBeweglich", text: "Abschreibung bewegliche Wirtschaftsgüter" },
];

export function ueberleitung(mappe: MappenSumme, report: SteuerReport): UeberleitungZeile[] {
  const titel = new Map<string, string>();
  for (const b of [...report.wohnungen, ...report.objekte, ...report.selbstgenutzt]) titel.set(b.id, b.titel);
  const zeilen: UeberleitungZeile[] = [];
  const stand = { e: mappe.einnahmenCent, a: mappe.ausgabenCent };
  const summe = (schluessel: UeberleitungSchluessel, text: string) =>
    zeilen.push({ schluessel, art: "summe", text, einnahmenCent: stand.e, ausgabenCent: stand.a, einzeln: [] });
  const schritt = (schluessel: UeberleitungSchluessel, text: string, e: number, a: number, einzeln: string[] = []) => {
    if (e === 0 && a === 0) return;
    stand.e += e;
    stand.a += a;
    zeilen.push({ schluessel, art: "schritt", text, einnahmenCent: e, ausgabenCent: a, einzeln });
  };
  /** Beträge je Ort sammeln und als Text nennen (nur Orte mit Betrag). */
  const jeOrt = (werte: { wohnungId: string | null; wohnobjektId: string | null; cent: number }[]) => {
    const m = new Map<string, number>();
    for (const w of werte) m.set((w.wohnungId ?? w.wohnobjektId) as string, (m.get((w.wohnungId ?? w.wohnobjektId) as string) ?? 0) + w.cent);
    return [...m].filter(([, c]) => c !== 0).map(([id, c]) => `${titel.get(id) ?? "Objekt, alle Einheiten selbst genutzt"}: ${euroText(c)}`);
  };

  summe("mappe", "Alle Buchungen laut Jahresmappe (volle Beträge)");
  schritt(
    "nichtSteuerrelevant",
    "Nicht als steuerrelevant markiert (z. B. Tilgung)",
    mappe.steuerrelevantEinnahmenCent - mappe.einnahmenCent,
    mappe.steuerrelevantAusgabenCent - mappe.ausgabenCent,
  );
  if (zeilen.length > 1) summe("steuerrelevant", "Steuerrelevante Buchungen laut Jahresmappe");

  const ausgaben = report.ansatz.filter((z) => z.art === "AUSGABE");
  const minus = (von: "teilCent" | "gezaehltCent", bis: "vollCent" | "teilCent") => ausgaben.map((z) => ({ ...z, cent: z[von] - z[bis] }));
  const verteilt = minus("teilCent", "vollCent");
  schritt("verteilung", "Verteilter Erhaltungsaufwand: Teile späterer Jahre (§ 82b EStDV)", 0, summiere(verteilt), jeOrt(verteilt));
  const selbst = minus("gezaehltCent", "teilCent");
  schritt("selbstnutzung", "Anteil der Selbstnutzung (taggenau)", 0, summiere(selbst), jeOrt(selbst));

  // d) Einnahme auf der Seite der Werbungskosten oder Ausgabe auf der Seite der Einnahmen: beide Seiten sinken
  const andereSeite = report.ansatz
    .filter((z) => (RUBRIK_SEITE[rubrikVon(z.kategorie, z.art)] === "einnahmen") !== (z.art === "EINNAHME"))
    .map((z) => ({ ...z, cent: -z.gezaehltCent }));
  schritt("umgliederung", "Erstattungen mit der Seite verrechnet, zu der sie gehören", summiere(andereSeite), summiere(andereSeite), jeOrt(andereSeite));

  schritt("grundsteuer", "Grundsteuer laut Bescheid, nicht gebucht", 0, report.gesamt.grundsteuerCent);
  for (const z of ZUSATZ) {
    const eigene = report.gesamt.zusatz.filter((x) => x.art === z.art);
    schritt(z.art, z.text, 0, summiere(eigene));
  }
  const g = report.gesamt.gliederung;
  schritt("unerklaert", "Nicht erklärte Abweichung – bitte melden", g.einnahmenCent - stand.e, g.werbungskostenCent - stand.a);
  summe("report", "Einnahmen und Werbungskosten laut Steuer-Report");
  return zeilen;
}

/** Betrag einer Zeile für PDF und Seite: Schritte mit Vorzeichen; eine 0 bleibt leer, damit die Änderung auffällt. */
export function ueberleitungBetrag(z: Pick<UeberleitungZeile, "art">, cent: number): string {
  if (z.art === "summe") return euroText(cent);
  return cent === 0 ? "" : cent > 0 ? `+${euroText(cent)}` : euroText(cent);
}

const summiere = (l: readonly { cent: number }[]) => l.reduce((s, x) => s + x.cent, 0);

const WEG: readonly UeberleitungSchluessel[] = ["nichtSteuerrelevant", "verteilung", "selbstnutzung", "umgliederung", "ruecklageZufuehrung"];
const KURZ: Partial<Record<UeberleitungSchluessel, string>> = {
  nichtSteuerrelevant: "nicht steuerrelevant",
  verteilung: "auf spätere Jahre verteilt",
  selbstnutzung: "Selbstnutzung",
  umgliederung: "Erstattungen verrechnet",
  ruecklageZufuehrung: "Zuführung zur Rücklage",
  grundsteuer: "Grundsteuer laut Bescheid",
  verteilt: "Teile aus Vorjahren",
  ruecklageEntnahme: "aus der Rücklage bezahlt",
  afa: "Abschreibung Gebäude",
  afaBeweglich: "Abschreibung bewegliche Wirtschaftsgüter",
  unerklaert: "nicht erklärt",
};

/** Ein Satz zu den Ausgaben: „Ausgaben laut Jahresmappe 4.210,00 €, davon nicht angesetzt 310,00 € (Selbstnutzung 310,00 €): ergibt … 3.900,00 €“ (ohne Pfeil: die PDF-Schrift hat keinen). */
export function ueberleitungSatz(zeilen: readonly UeberleitungZeile[]): string {
  const schritte = zeilen.filter((z) => z.art === "schritt" && z.ausgabenCent !== 0);
  const weg = schritte.filter((z) => WEG.includes(z.schluessel));
  const dazu = schritte.filter((z) => !WEG.includes(z.schluessel));
  const liste = (l: readonly UeberleitungZeile[], v: 1 | -1) => l.map((z) => `${KURZ[z.schluessel]} ${euroText(v * z.ausgabenCent)}`).join(", ");
  const s = (l: readonly UeberleitungZeile[]) => l.reduce((x, z) => x + z.ausgabenCent, 0);
  const teile = [`Ausgaben laut Jahresmappe ${euroText(zeilen[0].ausgabenCent)}`];
  if (weg.length > 0) teile.push(`davon steuerlich nicht angesetzt ${euroText(-s(weg))} (${liste(weg, -1)})`);
  if (dazu.length > 0) teile.push(`dazu ohne Buchung ${euroText(s(dazu))} (${liste(dazu, 1)})`);
  return `${teile.join(", ")}: ergibt Werbungskosten laut Steuer-Report ${euroText(zeilen[zeilen.length - 1].ausgabenCent)}.`;
}
