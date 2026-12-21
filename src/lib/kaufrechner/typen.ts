import type { Anschaffungsnah } from "./anschaffungsnah";
import type { MieteVergleich } from "./miete-vergleich";

// Ergebnistypen des Kaufrechners. Geld in ganzen Cent, Sätze und Renditen in Basispunkten (bp, 1 % = 100),
// Kaufpreisfaktor in Hundertsteln (22,5-fach = 2250). Monate werden ab dem Beginn der Finanzierung gezählt
// (Monat 1 = erste Rate); Kalendermonate als „JJJJ-MM“.

export interface Kaufnebenkosten {
  grunderwerbsteuerBp: number;
  /** true = Satz aus dem Bundesland (Vorgabe), false = im Szenario überschrieben */
  grunderwerbsteuerVorgabe: boolean;
  grunderwerbsteuerCent: number;
  notarGrundbuchCent: number;
  maklerCent: number;
  sonstigeCent: number;
  summeCent: number;
}

export interface Gesamtkosten {
  kaufpreisCent: number;
  nebenkosten: Kaufnebenkosten;
  investitionCent: number;
  /** Kaufpreis + Nebenkosten + Anfangsinvestition */
  gesamtCent: number;
  eigenkapitalCent: number;
  darlehenSummeCent: number;
  /** Eigenkapital / Gesamtkosten (null bei Gesamtkosten 0) */
  eigenkapitalquoteBp: number | null;
  /** Eigenkapital + Darlehen − Gesamtkosten: > 0 Überdeckung, < 0 Lücke */
  differenzCent: number;
}

/** Ein Jahr im Tilgungsplan (Jahr 1 = Monate 1–12 ab Beginn). */
export interface PlanJahr {
  jahr: number;
  /** Kalenderjahr des letzten Monats dieses Planjahres */
  kalenderjahr: number;
  zinsenCent: number;
  /** regelmäßige Tilgung (ohne Sondertilgung) */
  tilgungCent: number;
  sondertilgungCent: number;
  /** Summe der regelmäßigen Zahlungen (Zinsen + Tilgung, ohne Sondertilgung) */
  rateCent: number;
  restschuldCent: number;
}

export type LaufzeitStatus =
  /** schuldenfrei nach `monate` */
  | "getilgt"
  /** Rate deckt die Zinsen nicht (auch nicht nach der Zinsbindung): wird nie getilgt */
  | "nie"
  /** nach der Obergrenze (`MAX_MONATE`) noch Restschuld */
  | "zu-lang";

export interface DarlehenErgebnis {
  index: number;
  name: string;
  betragCent: number;
  /** regelmäßige Monatsrate nach der Anlaufzeit */
  rateCent: number;
  /** Monatsrate während der tilgungsfreien Anlaufzeit (nur Zinsen; 0 ohne Anlaufzeit) */
  anlaufRateCent: number;
  anschlusszinsBp: number;
  restschuldZinsbindungCent: number;
  /** Kalendermonat des Endes der Zinsbindung */
  zinsbindungEnde: string;
  laufzeit: { status: LaufzeitStatus; monate: number | null; ende: string | null };
  zinsenGesamtCent: number;
  jahre: PlanJahr[];
}

export interface Finanzierung {
  darlehen: DarlehenErgebnis[];
  /** Summe der regelmäßigen Monatsraten nach der Anlaufzeit */
  rateGesamtCent: number;
  /** durchschnittliche Monatsrate im ersten Jahr (Zinsen + Tilgung der Monate 1–12 / 12) */
  rateJahr1MonatCent: number;
  zinsenJahr1Cent: number;
  tilgungJahr1Cent: number;
  /** längste Laufzeit aller Darlehen; Status „nie“/„zu-lang“, wenn eines nicht fertig wird */
  laufzeit: { status: LaufzeitStatus; monate: number | null; ende: string | null };
  zinsenGesamtCent: number;
  /** Summe über alle Darlehen je Planjahr */
  jahre: PlanJahr[];
  /** Beginn „JJJJ-MM“ (Monat vor der ersten Rate) */
  beginn: string;
}

export interface Vermietung {
  jahresmieteSollCent: number;
  /** Kaufpreis / Jahreskaltmiete in Hundertsteln; null ohne Miete */
  kaufpreisfaktorHundertstel: number | null;
  /** Jahreskaltmiete / Kaufpreis */
  bruttoRenditeBp: number | null;
  /** (Jahresmiete nach Mietausfall − nicht umlagefähige Kosten − Rücklage) / Gesamtkosten */
  nettoRenditeBp: number | null;
  mietausfallJahrCent: number;
  nichtUmlagefaehigJahrCent: number;
  ruecklageJahrCent: number;
  /** null: Wohnfläche unbekannt, Rücklage mit 0 gerechnet */
  ruecklageOhneFlaeche: boolean;
  /** Miete nach Ausfall − Kosten − Rücklage − Raten, Jahr 1, je Monat (kann negativ sein) */
  ueberschussVorSteuernMonatCent: number;
  afaBp: number;
  afaVorgabe: boolean;
  afaBemessungCent: number;
  afaJahrCent: number;
  /** Anfangsinvestition zählt zur AfA-Bemessung (über der 15-Prozent-Grenze, § 6 Abs. 1 Nr. 1a EStG; `anschaffungsnah.ts`) */
  investitionAnschaffungsnah: boolean;
  /** Anfangsinvestition als Erhaltungsaufwand im steuerlichen Ergebnis des ersten Jahres (Option, nur unter der Grenze) */
  erhaltungJahr1Cent: number;
  /** Zuschlag zur Rücklage aus mittelfristigen Maßnahmen in Cent je m² und Jahr (Paket „kauf3“) */
  ruecklageZuschlagQmJahrCent: number;
  /** Miete nach Ausfall − Schuldzinsen − AfA − nicht umlagefähige Kosten (− Erhaltungsaufwand), erstes volles Jahr */
  steuerErgebnisJahr1Cent: number;
  /** Steuerersparnis (+) bzw. Mehrsteuer (−) im Jahr: −Ergebnis × Grenzsteuersatz */
  steuerwirkungJahrCent: number;
  ueberschussNachSteuernMonatCent: number;
  /** (Überschuss nach Steuern im Jahr + Tilgung Jahr 1) / Eigenkapital; null ohne Eigenkapital */
  eigenkapitalRenditeBp: number | null;
}

export interface Eigennutzung {
  /** durchschnittliche Rate Jahr 1 + laufende Kosten (+ mittelfristige Maßnahmen / 120, Paket „kauf3“), je Monat */
  belastungMonatCent: number;
  /** darin: mittelfristige Maßnahmen je Monat (Option) */
  mittelfristigMonatCent: number;
  ersparteMieteMonatCent: number;
  /** Belastung − ersparte Miete (positiv = mehr als bisher) */
  mehrbelastungMonatCent: number;
  /** getilgter Betrag (ohne Wertsteigerung, ohne Eigenkapital) nach 10 bzw. 20 Jahren */
  getilgt10JahreCent: number;
  getilgt20JahreCent: number;
}

/** Ergebnis einer Umkehrfrage. */
export type Umkehr =
  | { status: "ok"; wertCent: number }
  /** auch beim kleinsten/größten Wert des Suchbereichs nicht erreichbar */
  | { status: "nicht-erreichbar"; grund: string }
  /** schon an der Grenze des Suchbereichs erfüllt (z. B. jeder Kaufpreis bis zur Obergrenze) */
  | { status: "unbegrenzt"; grenzeCent: number };

export interface Umkehrfragen {
  /** Kaltmiete im Monat, bei der der Überschuss nach Steuern 0 ist */
  noetigeMieteNachSteuern: Umkehr;
  /** … vor Steuern */
  noetigeMieteVorSteuern: Umkehr;
  /** höchster Kaufpreis bei gegebener Miete, gleichem Eigenkapital und gleichen Konditionen (Überschuss nach Steuern ≥ 0) */
  hoechsterKaufpreisNachSteuern: Umkehr;
  hoechsterKaufpreisVorSteuern: Umkehr;
}

export interface StressVariante {
  schluessel: "anschlusszins" | "leerstand" | "instandhaltung";
  titel: string;
  /** Wenige Kennzahlen als Paare Bezeichnung → Wert (Cent, bp oder Monate laut `einheit`) */
  werte: { bezeichnung: string; einheit: "cent" | "bp" | "monate" | "laufzeit"; wert: number | null; vorher: number | null }[];
}

export interface Ergebnis {
  nutzung: "VERMIETUNG" | "EIGENNUTZUNG";
  kosten: Gesamtkosten;
  finanzierung: Finanzierung;
  /** nur bei VERMIETUNG */
  vermietung: Vermietung | null;
  /** nur bei VERMIETUNG */
  umkehr: Umkehrfragen | null;
  /** nur bei EIGENNUTZUNG */
  eigennutzung: Eigennutzung | null;
  stresstest: StressVariante[];
  /** Paket „kauf2“: Miete im Vergleich zur ortsüblichen Vergleichsmiete (nur bei VERMIETUNG und mit Vergleichsmiete) */
  mieteVergleich: MieteVergleich | null;
  /** Paket „kauf3“: 15-Prozent-Grenze (nur bei VERMIETUNG) */
  anschaffungsnah: Anschaffungsnah | null;
  /** Annahmen als kurze Sätze („So gerechnet: …“) je Gruppe */
  annahmen: { kosten: string; finanzierung: string; vermietung: string; eigennutzung: string; umkehr: string; stresstest: string; miete: string; sanierung: string };
  /** Hinweise (z. B. Satz der Grunderwerbsteuer unsicher, Wohnfläche fehlt) */
  hinweise: string[];
}
