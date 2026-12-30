// Daten der Auswertungen (Paket „auswertungen“). Beträge in ganzen Cent, Verhältnisse in Basispunkten. Dieselben Daten zeigen Seite
// und PDF (über `darstellung.ts`) und liefern REST und MCP. Fehlt etwas für eine Kennzahl, ist `wert` null und `fehlt` nennt es; lässt sie
// sich über einen Teil der Einheiten rechnen, steht der Wert da und `umfang` sagt, über wie viele und welche nicht.

import type { BuchungsArt, BuchungsKategorie } from "@/lib/finanzen";
import type { Stufe } from "@/lib/mietkonto/stufen";
import type { EinheitArt } from "@/lib/nutzung";
import type { Rubrik } from "@/lib/steuer/rubriken";
import type { Zeitraum } from "@/lib/zeitraum";
import type { AuswertungsWahl } from "./wahl";

/** Einheit (oder Eintrag am Objekt), die in einem Wert nicht enthalten ist; liest sich als „ohne <grund>: <ort>“ */
export interface Weggelassen {
  grund: string;
  ort: string;
  wohnungId: string | null;
}

/** Wert nur über einen Teil der Einheiten: „über 5 von 7 Einheiten“ */
export interface KennzahlUmfang {
  ueber: number;
  von: number;
  ohne: Weggelassen[];
}

export interface Kennzahl {
  wert: number | null;
  /** was für den Wert fehlt bzw. warum es ihn nicht gibt; leer, wenn `wert` gesetzt ist */
  fehlt: string[];
  /** nur, wenn `wert` nicht alles umfasst (Paket „feinschliff“: Renditen, Kaufpreis, Eigenkapital; „nachzug“: Leerstand, Kaltmiete je m²); fehlt die Angabe, ist alles enthalten */
  umfang?: KennzahlUmfang;
}

export interface EinheitStamm {
  id: string;
  /** „Lindenhof · WE 1“ */
  titel: string;
  art: EinheitArt;
  wohnobjektId: string;
  flaecheHundertstelQm: number | null;
  kaufdatum: Date | null;
  kaufpreisCent: number | null;
  selbstnutzungen: Zeitraum[];
  mietverhaeltnisse: (Zeitraum & { stufen: Stufe[] })[];
}

export interface Ort {
  wohnungId: string | null;
  wohnobjektId: string | null;
}

/** Gleiche Buchungen zusammengefasst (in der Datenbank gruppiert): Betrag je Buchung und Anzahl */
export interface Bewegung extends Ort {
  jahr: number;
  /** 0–11; nur bei der Auswertung eines einzelnen Jahres */
  monat: number | null;
  art: BuchungsArt;
  kategorie: BuchungsKategorie;
  betragCent: number;
  anzahl: number;
}

/** Was die Rechenfunktionen über Bestand und Auswahl wissen müssen; baut der Dienst (`src/server/dienste/auswertungen.ts`) */
export interface Rahmen {
  /** alle sichtbaren Einheiten und Objekte (für Regel „einzige Einheit“ und Selbstnutzung) */
  einheiten: EinheitStamm[];
  objekte: { id: string; name: string }[];
  /** Auswahl nach Ort und Eigentümer */
  gewaehlteEinheiten: ReadonlySet<string>;
  gewaehlteObjekte: ReadonlySet<string>;
  /** Anteil des gewählten Eigentümers an einem Betrag am Ort (ohne Eigentümer: der Betrag) */
  teil: (cent: number, ort: Ort) => number;
  heute: Date;
}

export interface Summe {
  einnahmenCent: number;
  ausgabenCent: number;
  ueberschussCent: number;
}

export interface UeberschussJahr extends Summe {
  jahr: number;
  /** in `ausgabenCent` enthalten */
  zinsenCent: number;
  tilgungCent: number;
  /** Ausgaben, die auf Selbstnutzung entfallen und darum nicht mitzählen */
  selbstnutzungCent: number;
  kaltmieteCent: number;
  bruttorenditeBp: Kennzahl;
  nettorenditeBp: Kennzahl;
  leerstandBp: Kennzahl;
  leerstandTage: number | null;
  kaltmieteJeQmCent: Kennzahl;
}

export interface UeberschussOrt {
  art: "wohnung" | "wohnobjekt";
  id: string;
  titel: string;
  gesamt: Summe;
  jahre: UeberschussJahr[];
}

export interface UeberschussDaten {
  jahre: UeberschussJahr[];
  gesamt: Summe & { selbstnutzungCent: number };
  /** nur bei einem einzelnen Jahr */
  monate: (Summe & { monat: number })[] | null;
  orte: UeberschussOrt[];
}

export interface KategorieZeile {
  kategorie: BuchungsKategorie;
  cent: number;
  anteilBp: number | null;
  jahre: { jahr: number; cent: number }[];
}

export interface GroessterPosten {
  buchungId: string;
  datum: Date;
  kategorie: BuchungsKategorie;
  beschreibung: string | null;
  ort: string;
  cent: number;
}

/** Je Jahr die Posten der Hausgeldabrechnungen (Abrechnungsjahr) */
export interface HausgeldJahr {
  jahr: number;
  abrechnungen: number;
  umlagefaehigCent: number;
  nichtUmlagefaehigCent: number;
}

export interface AusgabenDaten {
  gesamtCent: number;
  selbstnutzungCent: number;
  jahre: { jahr: number; cent: number }[];
  kategorien: KategorieZeile[];
  groesste: GroessterPosten[];
  hausgeld: HausgeldJahr[];
}

export interface SteuerJahr {
  jahr: number;
  einnahmenCent: number;
  werbungskostenCent: number;
  ergebnisCent: number;
  abschreibungCent: number;
  schuldzinsenCent: number;
  rubriken: { rubrik: Rubrik; cent: number }[];
  /** § 35a EStG für selbst genutzte Einheiten, volle Beträge; steht getrennt und zählt nicht zum Ergebnis */
  paragraf35a: { dienstleistungenCent: number; handwerkerCent: number; lohnanteilCent: number };
  /** Zahl der Punkte unter „Bitte prüfen“ im Steuer-Report */
  zuPruefen: number;
}

export interface SteuerDaten {
  jahre: SteuerJahr[];
  bereiche: { art: "wohnung" | "wohnobjekt"; id: string; titel: string; jahre: { jahr: number; einnahmenCent: number; werbungskostenCent: number; ergebnisCent: number }[] }[];
  /** Report je Eigentümer: Orte ohne zugeordneten Eigentümer (zählen bei niemandem) */
  ohneEigentuemer: string[];
}

export type RestschuldArt = "eingetragen" | "gerechnet" | "vorBeginn" | "beendet";

export interface Restschuld {
  cent: number | null;
  art: RestschuldArt | null;
  fehlt: string | null;
}

export interface DarlehenStamm extends Ort {
  id: string;
  bank: string;
  ortTitel: string;
  betragCent: number;
  /** Tausendstel-Prozent: 1,850 % = 1850 */
  zinssatzTausendstel: number | null;
  rateCent: number | null;
  beginn: Date | null;
  ende: Date | null;
  zinsbindungBis: Date | null;
  restschuldCent: number | null;
  restschuldStand: Date | null;
}

export interface DarlehenZeile {
  id: string;
  bank: string;
  ort: string;
  betragCent: number;
  zinssatzTausendstel: number | null;
  zinsbindungBis: Date | null;
  /** Restschuld am Ende der Zinsbindung */
  restBeiZinsbindungsende: Restschuld | null;
  jahre: (Restschuld & { jahr: number })[];
}

export interface VermoegenJahr {
  jahr: number;
  /** 31.12. bzw. heute im laufenden Jahr */
  stichtag: Date;
  zinsenCent: number;
  tilgungCent: number;
  restschuldCent: Kennzahl;
  kaufpreisCent: Kennzahl;
  /** Kaufpreis minus Restschuld derselben Einheiten; keine Bewertung */
  eigenkapitalCent: Kennzahl;
  /** die beiden Seiten der Rechnung; weichen von `kaufpreisCent` und `restschuldCent` ab, wenn `umfang` etwas weglässt */
  eigenkapitalAus: { kaufpreisCent: number; restschuldCent: number } | null;
}

export interface DarlehenDaten {
  jahre: VermoegenJahr[];
  darlehen: DarlehenZeile[];
}

export type AuswertungsDaten =
  | ({ thema: "ueberschuss" } & UeberschussDaten)
  | ({ thema: "ausgaben" } & AusgabenDaten)
  | ({ thema: "steuer" } & SteuerDaten)
  | ({ thema: "darlehen" } & DarlehenDaten);

export interface Auswertung {
  wahl: AuswertungsWahl;
  /** „Alle Objekte“, Name des Objekts oder der Einheit */
  bereichTitel: string;
  eigentuemer: { id: string; name: string } | null;
  stand: Date;
  /** das laufende Jahr ist dabei: Zahlen bis heute */
  laufendesJahr: boolean;
  hinweise: string[];
  daten: AuswertungsDaten;
}
