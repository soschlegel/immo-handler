// Liste „Was noch fehlt“ (Paket „einstieg“): Formen der geladenen Angaben und der Funde. Reine Typen; geladen wird in
// src/server/einrichtung/daten.ts (gesammelt, eine feste Zahl von Abfragen), geprüft in ./pruefungen.ts.

import type { ReportAbschreibung } from "@/lib/steuer/zusatz";
import type { HausgeldAngabe } from "@/lib/steuer/ruecklage";
import type { Zeitraum } from "@/lib/zeitraum";
import type { FernablesbarAntwort } from "@/lib/nebenkosten/fernablesung";
import type { ErinnerungsMietverhaeltnis } from "@/lib/mietvertrag/unterschrift";

/** nötig = ohne die Angabe rechnet oder zeigt die App etwas falsch; empfohlen = hilft; möglich = Komfort, nicht nötig. */
export type Wichtigkeit = "noetig" | "empfohlen" | "moeglich";

export type EinheitArt = "WOHNUNG" | "HAUS" | "STELLPLATZ";

export interface EObjekt {
  id: string;
  name: string;
  bundesland: string | null;
  baujahr: number | null;
  weg: boolean;
  /** alle Einheiten des Objekts (auch solche außerhalb der Sicht; nur gezählt) */
  einheitenGesamt: number;
  /** Arten der Einheiten (gezählt wie oben) */
  arten: EinheitArt[];
  energieausweis: boolean;
  /** Nebenkosten bzw. Hauskosten dieses Objekts verteilen etwas nach Personen */
  personenUmlage: boolean;
  /** Paket „stichtage“: Antwort des Prüfpunkts zur Fernablesung; Posten der Kostenarten 4–6 in Neben- oder Hauskosten */
  fernablesbar?: FernablesbarAntwort | null;
  heizkosten?: boolean;
  /** Paket „einstieg2“: eigene Eigentumsanteile am Objekt (nur Administratoren geladen, sonst undefined) */
  eigeneAnteile?: boolean;
}

export interface EEinheit {
  id: string;
  bezeichnung: string;
  art: EinheitArt;
  wohnobjektId: string;
  objektName: string;
  /** Objekt ohne WEG (für den Energieausweis eines Hauses an der Einheit) */
  objektWeg: boolean;
  wohnflaeche: boolean;
  energieausweis: boolean;
  zaehler: number;
  ohneAbschreibung: boolean;
  version: number;
  /** wirksame Anteile in Basispunkten (über `eigentumDerEinheiten`); leer = keine Eigentümer */
  anteile: number[];
  selbstnutzungen: Zeitraum[];
  /**
   * Paket „einstieg2“: Bankverbindung, wie Schreiben sie nehmen (`bankFuerSchreiben` über `vermieterAus`); nur
   * Administratoren geladen. `eigentuemer`: die wirksamen Eigentümer (bei Quelle „eigentuemer“).
   */
  bank?: { hinterlegt: boolean; quelle: "eigentuemer" | "betreiber" | "keine"; eigentuemer: { id: string; name: string }[] };
}

export interface EMietverhaeltnis {
  id: string;
  wohnungId: string;
  beginn: Date;
  ende: Date | null;
  kautionCent: number | null;
  personen: number | null;
  mieter: { name: string; email: boolean }[];
  kontoAb: Date | null;
  /** aus dem Mietkonto: Rückstand nach der Schonfrist seit (null = keiner bzw. nicht gerechnet) */
  rueckstandSeit: Date | null;
}

export interface EZaehler {
  id: string;
  nummer: string;
  art: string;
  wohnungId: string | null;
  wohnobjektId: string | null;
  letzterStand: Date | null;
}

export interface EinrichtungsDaten {
  heute: Date;
  /** ADMIN in der Web-Sitzung: Betreiber und Automatik */
  verwalten: boolean;
  objekte: EObjekt[];
  einheiten: EEinheit[];
  mietverhaeltnisse: EMietverhaeltnis[];
  zaehler: EZaehler[];
  /** Mietbuchungen an Einheiten ohne Mietverhältnis (Datum), je Einheit */
  mietbuchungenOhneMv: { wohnungId: string; datum: Date }[];
  /** Abschreibungsreihen (Regel des Steuer-Reports) */
  abschreibungen: ReportAbschreibung[];
  /** Hausgeld des abgeschlossenen Vorjahres je Einheit (voll, steuerrelevant, Ausgaben minus Erstattungen) */
  hausgeldVorjahr: Map<string, number>;
  hausgeldAngaben: HausgeldAngabe[];
  /** nur bei `verwalten` */
  betreiber: { vorhanden: boolean } | null;
  /** Paket „einstieg2“: Einladungen mit eingeschränkter Sicht und Zahl ihrer Zuordnungen (nur Administratoren) */
  zugaenge?: { id: string; email: string; eigentuemer: number; freigaben: number }[];
  automatik: { texterkennung: boolean; ki: boolean; gmail: boolean } | null;
  /** Mitteilungen der Person; null, wenn die Installation sie ausgeschaltet hat */
  mitteilungen: { geraete: number; eingeschaltet: boolean } | null;
  /** Paket „konto“: eigene Kontoauszug-Importe (null = die Person darf nicht buchen) */
  kontoauszug?: { importe: number } | null;
  /** Paket „kaution“: erfasste Einzahlungen je Mietverhältnis (Cent), Mietverhältnisse mit Bürgschaft, Buchungen der
   * Kategorie „Sonstige“ mit „Kaution“ in der Beschreibung je Ort (Anzahl) */
  kaution?: {
    eingezahlt: Map<string, number>;
    buergschaft: Set<string>;
    buchungen: { wohnungId: string | null; wohnobjektId: string | null; anzahl: number }[];
  };
  /** Paket „vertrag“: Stand der Unterschriften je Mietverhältnis mit erzeugtem Mietvertrag */
  unterschriften?: Map<string, ErinnerungsMietverhaeltnis>;
}

export type EintragArt = "wohnobjekt" | "wohnung" | "mietverhaeltnis" | "zaehler" | "einstellung" | "eigentuemer";

/** Ein betroffener Eintrag mit Link zur Stelle, an der man es behebt. */
export interface Eintrag {
  art: EintragArt;
  id: string;
  titel: string;
  href: string;
  /** Objekt des Eintrags (Filter, Sicht); null bei Einstellungen */
  wohnobjektId: string | null;
  /** kurze Einzelheit, z. B. „Baujahr fehlt“ */
  zusatz?: string;
}

export interface Fund {
  /** eindeutig: `${pruefung}:${eintrag.id}` */
  schluessel: string;
  pruefung: string;
  eintrag: Eintrag;
}
