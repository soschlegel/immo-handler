// Typen des Kontoabgleichs (Paket „konto“): was die Erkenner bekommen (Umsatz mit Schlüsseln, Kontext aus den
// Stammdaten im Bereich der Person) und was sie liefern (Vorschlag mit Begründung). Gespeichert wird ein Vorschlag
// nur mit Ids, Zahlen und festen Codes – Namen und Titel kommen beim Anzeigen aus den Verweisen.

import type { BuchungsKategorie } from "@/lib/finanzen";
import type { Laufzeit, Stufe } from "@/lib/mietkonto/stufen";
import type { Anpassung } from "@/lib/mietkonto/forderungen";
import type { AufteilHinweis, AufteilRegel, GebuchtEintrag } from "./aufteilung";
import type { Umsatz } from "./umsatz";
import type { Befund, ZeilenBefund } from "./vorhanden";

/** Umsatz mit den Schlüsseln, die der Dienst (HMAC) bildet. */
export interface ErkennUmsatz extends Umsatz {
  ibanHash: string | null;
}

export interface KontextMietverhaeltnis extends Laufzeit {
  id: string;
  wohnungId: string;
  stufen: readonly Stufe[];
  anpassungen: readonly Anpassung[];
  /** offener Betrag der ältesten offenen Monatsforderung (null = nichts offen) */
  aeltesteOffeneCent: number | null;
  /** offene Ergebnisse versendeter Nebenkostenabrechnungen (positiv = Nachzahlung, negativ = Guthaben) */
  offeneAbrechnungen: { id: string; jahr: number; offenCent: number }[];
  /** gemerkte IBANs (Hash) mit „gültig bis“ */
  ibans: { hash: string; gueltigBis: Date | null }[];
  /** Mieternamen (Normalform `nameNormal`) – nur zum Vorschlagen, nie für sichere Treffer */
  mieterNamen: string[];
  /** Kaution (Paket „kaution“): passende Beträge einer Einzahlung und Guthaben; fehlt = keine Angaben geladen */
  kaution?: { passend: number[]; guthabenCent: number };
}

export interface KontextDarlehen {
  id: string;
  /** Darlehensnummer nur Ziffern und Buchstaben (null = nicht erfasst) */
  nummer: string | null;
  ibans: string[];
  /** gemerkte Darlehensnummern aus bestätigten Zuordnungen */
  nummernGemerkt: string[];
  restschuldStand: Date | null;
}

export interface KontextHausgeld {
  /** Vertragsnummer der Hausverwaltung (Normalform) → Einheit */
  vertragsnummer: string;
  wohnungId: string;
  ibanHash: string | null;
  /** zuletzt bestätigtes Hausgeld (Hausgeld + Rücklage) */
  betragCent: number | null;
}

export interface KontextGrundsteuer {
  wohnungId: string;
  jahr: number;
  betragCent: number;
  /** Aktenzeichen des Bescheids (Normalform) */
  aktenzeichen: string | null;
  /** Paket „konto3“ (gemeinsame Lastschrift): Wohnobjekt der Einheit und ihre Eigentümer (sortierte Ids, null = keine) */
  wohnobjektId?: string;
  eigentuemer?: string | null;
}

export interface KontextGrundsteuerZuordnung {
  kassenzeichen: string;
  wohnungId: string;
  ibanHash: string | null;
}

/** Paket „aufteilen“: gemerkte Aufteilung (Gegenkonto als Hash, optional Schlüssel aus dem Verwendungszweck). */
export interface KontextAufteilung {
  id: string;
  /** null = ohne Umsatz nur über den Schlüssel hinterlegt (Paket „abgleich“; dann nie sicher) */
  ibanHash: string | null;
  /** Normalform (`schluesselNormal`), muss im Verwendungszweck vorkommen; null = jede Zahlung dieses Gegenkontos */
  schluessel: string | null;
  kategorie: BuchungsKategorie;
  regel: AufteilRegel;
  teile: { wohnungId?: string; wohnobjektId?: string; promille: number | null; flaecheHundertstel: number | null }[];
}

export interface Kontext {
  mietverhaeltnisse: readonly KontextMietverhaeltnis[];
  darlehen: readonly KontextDarlehen[];
  hausgeld: readonly KontextHausgeld[];
  grundsteuern: readonly KontextGrundsteuer[];
  grundsteuerZuordnungen: readonly KontextGrundsteuerZuordnung[];
  /** Paket „aufteilen“ (fehlt = keine geladen) */
  aufteilungen?: readonly KontextAufteilung[];
  /** Paket „aufteilen“: gebuchte Grundsteuer je Einheit und Monat; der Import lädt sie nach jeder Buchung neu */
  grundsteuerGebucht?: GebuchtEintrag[];
}

export const VORSCHLAG_ARTEN = [
  "MIETE",
  "NK_ABRECHNUNG",
  "MIETE_MIT_NACHZAHLUNG",
  "DARLEHEN",
  "HAUSGELD",
  "SONDERUMLAGE",
  "WEG_ERGEBNIS",
  "GRUNDSTEUER",
  "KAUTION",
  "KAUTION_WEITERLEITUNG",
  "OHNE_BEZUG",
  "AUFTEILUNG",
  "BUCHUNG",
  "UNBEKANNT",
] as const;
export type VorschlagArt = (typeof VORSCHLAG_ARTEN)[number];

export const VORSCHLAG_ART_TEXT: Record<VorschlagArt, string> = {
  MIETE: "Mietzahlung",
  NK_ABRECHNUNG: "Zahlung zur Nebenkostenabrechnung",
  MIETE_MIT_NACHZAHLUNG: "Miete mit Nachzahlung",
  DARLEHEN: "Darlehensrate",
  HAUSGELD: "Hausgeld",
  SONDERUMLAGE: "Sonderumlage",
  WEG_ERGEBNIS: "Abrechnungsergebnis der Hausverwaltung",
  GRUNDSTEUER: "Grundsteuer",
  KAUTION: "Kaution",
  KAUTION_WEITERLEITUNG: "Weiterleitung auf das Kautionskonto",
  OHNE_BEZUG: "Ohne Bezug zur Vermietung",
  AUFTEILUNG: "Aufteilung auf mehrere Einheiten",
  BUCHUNG: "Buchung",
  UNBEKANNT: "Unbekannt",
};

/** Ziel eines Vorschlags (nur Ids und Zahlen). */
export interface Ziel {
  mietverhaeltnisId?: string;
  darlehenId?: string;
  wohnungId?: string;
  wohnobjektId?: string;
  abrechnungId?: string;
  /** Darlehen: Zins, Tilgung, neuer Saldo laut Verwendungszweck */
  zinsCent?: number;
  tilgungCent?: number;
  saldoCent?: number;
  /** Hausgeld: Anteil Rücklage laut Verwendungszweck, Vertragsnummer (Normalform) */
  ruecklageCent?: number;
  hausgeldCent?: number;
  vertragsnummer?: string;
  /** Grundsteuer: Kassenzeichen (Normalform) */
  kassenzeichen?: string;
  /** Jahr (Abrechnung, Grundsteuer) bzw. Monat „JJJJ-MM“ (Hausgeld) */
  jahr?: number;
  monat?: string;
  /** kombinierte Zahlung: Teil Miete und Teil Nachzahlung */
  mieteCent?: number;
  nachzahlungCent?: number;
  /** freie Buchung: Kategorie */
  kategorie?: BuchungsKategorie;
  /** Kaution: erfasste Kautionsbewegung (nach dem Buchen; für das Zurücknehmen) */
  kautionsbewegungId?: string;
  /**
   * Paket „konto3“ (nach dem Erledigen, für das Zurücknehmen): Restschuld, die dieser Umsatz gesetzt hat, mit dem
   * vorherigen Stand; „unveraendert“ = der Umsatz hat die Restschuld nicht geändert; fehlt = unbekannt (ältere Umsätze).
   */
  restschuld?: RestschuldGesetzt | "unveraendert";
  /** Paket „konto3“: beim Bestätigen gemerkte Zuordnung und ob sie dabei neu angelegt wurde */
  gemerktZuordnungId?: string;
  gemerktNeu?: boolean;
}

/** Paket „konto3“: Restschuld, die ein Umsatz gesetzt hat (Datum „JJJJ-MM-TT“), und der Stand davor. */
export interface RestschuldGesetzt {
  cent: number;
  stand: string;
  vorherCent: number | null;
  vorherStand: string | null;
}

/** Paket „aufteilen“: eine Zeile einer Aufteilung (genau ein Ort). */
export interface AufteilZeile {
  wohnungId?: string;
  wohnobjektId?: string;
  betragCent: number;
  /** schon gebucht? je Zeile (vorhanden.ts) und Kandidaten zum Verknüpfen */
  befund?: ZeilenBefund;
  vorhandene?: string[];
  /** nach dem Buchen: mit einer vorhandenen Buchung verknüpft statt neu gebucht (Zurücknehmen löscht sie nicht) */
  verknuepft?: boolean;
  /** nach dem Buchen: die Buchungen dieser Zeile */
  buchungIds?: string[];
}

/** Paket „aufteilen“: Aufteilung eines Umsatzes auf mehrere Orte mit gemeinsamer Kategorie. */
export interface Aufteilung {
  kategorie: BuchungsKategorie;
  /** gemerkte Zuordnung und ihre Regel (fehlt = von Hand) */
  zuordnungId?: string;
  regel?: AufteilRegel;
  /** ausgerechnete Zeilen; null = kein Vorschlag (z. B. Jahresbetrag fehlt), Orte ohne Beträge in `orte` */
  zeilen: AufteilZeile[] | null;
  orte?: { wohnungId?: string; wohnobjektId?: string }[];
  hinweise: AufteilHinweis[];
  /** Paket „konto3“: von selbst erkannte gemeinsame Lastschrift (keine gemerkte Aufteilung; nur Vorschlag) */
  erkannt?: boolean;
}

/** Begründung als fester Code mit Zahlen (Texte: `grundText`). */
export interface Grund {
  code: GrundCode;
  cent?: number;
  cent2?: number;
  jahr?: number;
  /** nur Werte aus dem Verwendungszweck (Vertragsnummer, Kassenzeichen, Darlehensnummer) */
  wert?: string;
}

export type GrundCode =
  | "iban_bekannt"
  | "iban_unbekannt"
  | "iban_abgelaufen"
  | "betrag_passt"
  | "betrag_weicht_ab"
  | "name_passt"
  | "warmmiete_passt"
  | "mehrere_kandidaten"
  | "nachzahlung_im_zweck"
  | "nachzahlung_offen"
  | "abrechnung_passt"
  | "abrechnung_fehlt"
  | "darlehen_nummer"
  | "darlehen_unbekannt"
  | "summe_passt"
  | "summe_stimmt_nicht"
  | "angaben_fehlen"
  | "vertrag_bekannt"
  | "vertrag_unbekannt"
  | "hausgeld_neu"
  | "sonderumlage"
  | "sonderumlage_steuer"
  | "weg_ergebnis"
  | "grundsteuer_kassenzeichen"
  | "grundsteuer_unbekannt"
  | "grundsteuer_fehlt"
  | "kaution"
  | "kaution_passt"
  | "kaution_weicht_ab"
  | "kaution_rueckzahlung"
  | "kaution_weiterleitung"
  | "bankzins"
  | "kein_treffer"
  | "vorhandene_buchung"
  | "schon_gebucht_monat"
  | "jahresbetrag"
  | "doppelzahlung"
  | "gleicher_betrag"
  | "jahresbetrag_ausgeschoepft"
  | "ort_unsicher"
  | "zurueckgenommen"
  | "inhalt_geloescht"
  | "hinweis_kategorie"
  | "aufteilung_gemerkt"
  | "aufteilung_offene_rate"
  | "aufteilung_von_hand"
  | "aufteilung_hinweis"
  | "aufteilung_erkannt"
  | "aufteilung_mehrdeutig";

export interface Vorschlag {
  art: VorschlagArt;
  /** sicherer Treffer: wird beim Einlesen ohne Rückfrage gebucht */
  sicher: boolean;
  ziel: Ziel;
  gruende: Grund[];
  /** vorhandene Buchungen, mit denen der Umsatz verknüpft werden kann */
  vorhandene?: string[];
  /** Paket „konto2“: möglicherweise schon gebucht (`src/lib/kontoabgleich/vorhanden.ts`); nie sicher, nie gesammelt */
  befund?: Befund;
  /**
   * Paket „abgleich“: genau eine Menge vorhandener Buchungen ist diese Mietzahlung (`findeMiete`); das Einlesen verknüpft
   * sie ohne Rückfrage, die Prüfliste bietet „eindeutige verknüpfen“ an.
   */
  eindeutig?: boolean;
  /** Paket „abgleich“: die vorhandenen Buchungen sind ohne bekanntes Ziel über alle Orte gefunden – der Mensch wählt */
  ortUnsicher?: boolean;
  /** Paket „aufteilen“: nur bei art AUFTEILUNG */
  aufteilung?: Aufteilung;
}
