// Datentypen der Jahresmappe („Belege nach Jahr“, Pakete „belege“ und „sichten“). Gemeinsam für Dienst, Oberfläche, Export,
// REST und MCP. Beträge in ganzen Cent.

import type { GerechneteZeile, RohReihe, RohVerteilt } from "./gerechnet";
import type { BuchungsArt, BuchungsKategorie } from "@/lib/finanzen";
import type { Steuerermaessigung } from "@/lib/steuer-report";
import type { BuchungJahrNach, JahresQuelle, Sicht } from "./jahr";

/** Arten (Gruppen) der Mappe in fester Reihenfolge. */
export const BELEG_ARTEN = ["buchung", "rechnung", "abrechnung", "korrespondenz", "sonstiges"] as const;
export type BelegArt = (typeof BELEG_ARTEN)[number];
/** Arten, die Dateien enthalten (Ordner im ZIP). */
export type DokumentGruppe = Exclude<BelegArt, "buchung">;

export const BELEG_ART_TITEL: Record<BelegArt, string> = {
  buchung: "Buchungen",
  rechnung: "Rechnungen",
  abrechnung: "Abrechnungen",
  korrespondenz: "Bescheide und Korrespondenz",
  sonstiges: "Sonstiges",
};

export const SICHT_TITEL: Record<Sicht, string> = {
  steuerlich: "Steuerlich",
  angefallen: "Angefallen",
};

/** Ein Satz je Sicht (Seite, Hilfe, Deckblatt des Exports). */
export const SICHT_ERKLAERUNG: Record<Sicht, string> = {
  steuerlich:
    "Nach Zahlung (Zu- und Abflussprinzip): Buchungen und ihre Belege stehen im Jahr der Zahlung; Abrechnungen zusätzlich im Jahr ihrer Nachzahlung bzw. ihres Guthabens.",
  angefallen:
    "Nach Zugehörigkeit: Belege stehen im Jahr ihres Belegdatums, Abrechnungen im Abrechnungsjahr, Buchungen beim Jahr ihres Belegs – egal, wann gezahlt wurde.",
};

export const STEUER_FILTER = ["alle", "steuerrelevant", "35a"] as const;
export type SteuerFilter = (typeof STEUER_FILTER)[number];

export const STEUER_FILTER_TITEL: Record<SteuerFilter, string> = {
  alle: "Alle Einträge",
  steuerrelevant: "Steuerrelevant",
  "35a": "§ 35a EStG",
};

export type MappenBereich = { art: "gesamt" } | { art: "wohnobjekt"; id: string } | { art: "wohnung"; id: string };

export interface MappenWahl {
  jahr: number;
  sicht: Sicht;
  bereich: MappenBereich;
  steuer: SteuerFilter;
  /** null = alle Arten */
  art: BelegArt | null;
  /** Paket „eigentuemer“: Id eines Eigentümers (nur Orte mit seinem Anteil, Summen anteilig); fehlt/null = alle */
  eigentuemer?: string | null;
}

/** Ort eines Eintrags: Titel „Objekt · Einheit“ bzw. „Objekt (am Objekt)“. */
export interface MappenOrt {
  titel: string;
  wohnobjektId: string;
  wohnungId: string | null;
}

// ---------------------------------------------------------------------------------------------------------------
// Rohdaten (vom Dienst geladen, schon auf Jahr und Bereich eingegrenzt bzw. bei Dokumenten als Kandidaten)
// ---------------------------------------------------------------------------------------------------------------

export interface RohBuchung {
  id: string;
  datum: Date;
  art: BuchungsArt;
  kategorie: BuchungsKategorie;
  betragCent: number;
  beschreibung: string | null;
  steuerrelevant: boolean;
  steuerermaessigung: Steuerermaessigung | null;
  lohnanteilCent: number | null;
  ort: MappenOrt;
  /** Buchung am Wohnobjekt (in der Mappe einer Einheit nur, wenn das Objekt genau diese Einheit hat) */
  amObjekt: boolean;
  mieter: string | null;
  /** Beleg mit den Angaben für das Jahr in der Sicht „angefallen“ */
  beleg: { id: string; titel: string; datum: Date | null; abrechnungJahr: number | null } | null;
}

export interface RohAbrechnung {
  id: string;
  art: "HAUSGELD" | "NEBENKOSTEN";
  jahr: number;
  zeitraumVon: Date;
  zeitraumBis: Date;
  status: string;
  gesamtCent: number | null;
  ergebnisCent: number | null;
  ort: MappenOrt;
  /** Summe der nach § 35a gekennzeichneten Posten */
  posten35a: { anzahl: number; betragCent: number; lohnanteilCent: number };
  /** Buchungen (aller Jahre), deren Beleg ein Dokument dieser Abrechnung ist – z. B. die Nachzahlung */
  zahlungen: { id: string; datum: Date }[];
}

export interface RohDokument {
  id: string;
  titel: string;
  kategorie: string;
  datum: Date | null;
  erstelltAm: Date;
  dateiname: string;
  mimeTyp: string;
  groesse: number;
  sha256: string;
  ort: MappenOrt;
  abrechnungId: string | null;
  abrechnungJahr: number | null;
  /** alle Buchungen, deren Beleg das Dokument ist (auch anderer Jahre) */
  buchungen: { id: string; datum: Date }[];
}

/** Rohdaten eines Jahres. Buchungen, Abrechnungen und Dokumente sind Kandidaten beider Sichten. */
export interface MappenDaten {
  jahr: number;
  bereichTitel: string;
  buchungen: RohBuchung[];
  abrechnungen: RohAbrechnung[];
  dokumente: RohDokument[];
  /** Hinweise des Dienstes (Selbstnutzung, Buchungen am Objekt) */
  hinweise: string[];
  /** Paket „steuer“: Abschreibungsreihen und verteilte Instandhaltungen der Vorjahre (Sicht „steuerlich“) */
  reihen?: RohReihe[];
  verteilte?: RohVerteilt[];
}

// ---------------------------------------------------------------------------------------------------------------
// Ergebnis
// ---------------------------------------------------------------------------------------------------------------

export interface MappenBuchung extends RohBuchung {
  typ: "buchung";
  /** Ausgabe ohne Beleg (Lücke für den Steuerberater) */
  ohneBeleg: boolean;
  /** wonach die Buchung in diesem Jahr steht (Sicht „angefallen“: Beleg oder Abrechnung, sonst Zahlung) */
  jahrNach: BuchungJahrNach;
  /** Zahlung (Buchungsdatum) liegt in einem anderen Jahr als die Mappe */
  zahlungInAnderemJahr: boolean;
  /** Mappe je Eigentümer: sein Anteil am Ort in Hundertstel-Prozent (Betrag bleibt voll) */
  anteilBasispunkte?: number;
}

export interface MappenDokument {
  typ: "dokument";
  id: string;
  titel: string;
  kategorie: string;
  /** Datum in der Mappe: Belegdatum, sonst Tag des Hochladens */
  datum: Date;
  ohneBelegdatum: boolean;
  quelle: JahresQuelle;
  dateiname: string;
  mimeTyp: string;
  groesse: number;
  sha256: string;
  ort: MappenOrt;
  abrechnungId: string | null;
  /** Ordner bzw. Gruppe */
  gruppe: DokumentGruppe;
  /** Ids der Buchungen dieses Jahres, deren Beleg das Dokument ist */
  belegZu: string[];
  steuerrelevant: boolean;
  steuer35a: boolean;
  /** Sicht „steuerlich“: Dokument ohne Buchung und ohne Abrechnung („keine Zahlung erfasst“) */
  ohneZahlung: boolean;
  /** Mappe je Eigentümer: sein Anteil am Ort in Hundertstel-Prozent */
  anteilBasispunkte?: number;
}

export interface MappenAbrechnung extends RohAbrechnung {
  typ: "abrechnung";
  datum: Date;
  dokumente: MappenDokument[];
  /** Sicht „steuerlich“: steht nur als Nachweis einer Zahlung dieses Jahres hier (Abrechnungsjahr ist ein anderes) */
  nachweisZahlung: boolean;
  /** Sicht „steuerlich“, im Abrechnungsjahr: Ergebnis ungleich 0, aber keine Zahlung erfasst */
  ohneZahlung: boolean;
  /** Mappe je Eigentümer: sein Anteil am Ort in Hundertstel-Prozent */
  anteilBasispunkte?: number;
}

export type MappenEintrag = MappenBuchung | MappenDokument | MappenAbrechnung;

export interface MappenGruppe {
  art: BelegArt;
  titel: string;
  eintraege: MappenEintrag[];
}

export interface MappenSummen {
  einnahmenCent: number;
  ausgabenCent: number;
  steuerrelevantEinnahmenCent: number;
  steuerrelevantAusgabenCent: number;
  /** § 35a aus Buchungen */
  p35aBetragCent: number;
  p35aLohnanteilCent: number;
  /** § 35a aus Posten der Abrechnungen des Jahres (nur im Abrechnungsjahr gezählt; nur Angabe, volle Beträge) */
  p35aAbrechnungBetragCent: number;
  p35aAbrechnungLohnanteilCent: number;
  anzahlBuchungen: number;
  /** Abrechnungen der Mappe, auch solche, die nur als Nachweis einer Zahlung dastehen */
  anzahlAbrechnungen: number;
  anzahlDokumente: number;
}

export interface Jahresmappe {
  jahr: number;
  sicht: Sicht;
  bereichTitel: string;
  steuer: SteuerFilter;
  art: BelegArt | null;
  summen: MappenSummen;
  /** nur Gruppen mit Einträgen, in der Reihenfolge von BELEG_ARTEN */
  gruppen: MappenGruppe[];
  /**
   * Lücken für den Steuerberater. `belegeOhneZahlung` nur in der Sicht „steuerlich“ (sonst null): Rechnungen ohne
   * Buchung und Abrechnungen mit Ergebnis ungleich 0 ohne erfasste Zahlung.
   */
  luecken: { ausgabenOhneBeleg: number; dokumenteOhneBelegdatum: number; belegeOhneZahlung: number | null };
  hinweise: string[];
  /** Dateien für den Export in Reihenfolge der Gruppen, ohne Doppelte (mit den Belegen sichtbarer Buchungen) */
  dateien: MappenDokument[];
  /** Paket „steuer“: gerechnete Zeilen ohne Beleg (AfA, verteilte Teile), nur in der Sicht „steuerlich“ */
  gerechnet: GerechneteZeile[];
  /** Paket „eigentuemer“: Mappe für diesen Eigentümer (Summen mit seinem Anteil) */
  eigentuemer?: { id: string; name: string };
  /** Mappe je Eigentümer: Orte der Gesamtmappe ohne zugeordnete Eigentümer (zählen bei niemandem) */
  ohneEigentuemer?: string[];
}
