// Datentypen der Jahresmappe („Belege nach Jahr“, Paket „belege“). Gemeinsam für Dienst, Oberfläche, Export,
// REST und MCP. Beträge in ganzen Cent.

import type { BuchungsArt, BuchungsKategorie } from "@/lib/finanzen";
import type { Steuerermaessigung } from "@/lib/steuer-report";
import type { JahresQuelle } from "./jahr";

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
  bereich: MappenBereich;
  steuer: SteuerFilter;
  /** null = alle Arten */
  art: BelegArt | null;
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
  beleg: { id: string; titel: string } | null;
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

export interface MappenDaten {
  jahr: number;
  bereichTitel: string;
  buchungen: RohBuchung[];
  abrechnungen: RohAbrechnung[];
  dokumente: RohDokument[];
  /** Hinweise des Dienstes (Selbstnutzung, Buchungen am Objekt) */
  hinweise: string[];
}

// ---------------------------------------------------------------------------------------------------------------
// Ergebnis
// ---------------------------------------------------------------------------------------------------------------

export interface MappenBuchung extends RohBuchung {
  typ: "buchung";
  /** Ausgabe ohne Beleg (Lücke für den Steuerberater) */
  ohneBeleg: boolean;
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
}

export interface MappenAbrechnung extends RohAbrechnung {
  typ: "abrechnung";
  datum: Date;
  dokumente: MappenDokument[];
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
  /** § 35a aus Posten der Abrechnungen des Jahres (nur Angabe, volle Beträge) */
  p35aAbrechnungBetragCent: number;
  p35aAbrechnungLohnanteilCent: number;
  anzahlBuchungen: number;
  anzahlAbrechnungen: number;
  anzahlDokumente: number;
}

export interface Jahresmappe {
  jahr: number;
  bereichTitel: string;
  steuer: SteuerFilter;
  art: BelegArt | null;
  summen: MappenSummen;
  /** nur Gruppen mit Einträgen, in der Reihenfolge von BELEG_ARTEN */
  gruppen: MappenGruppe[];
  luecken: { ausgabenOhneBeleg: number; dokumenteOhneBelegdatum: number };
  hinweise: string[];
  /** Dateien für den Export in Reihenfolge der Gruppen, ohne Doppelte (mit den Belegen sichtbarer Buchungen) */
  dateien: MappenDokument[];
}
