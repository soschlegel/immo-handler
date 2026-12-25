// Schäden (Paket „schaeden“): feste Listen mit Bezeichnungen und Grenzen. Reine Daten (Server und Browser).

export const SCHADEN_STATUS = ["GEMELDET", "IN_PRUEFUNG", "BEAUFTRAGT", "TERMIN", "ERLEDIGT", "ABGELEHNT"] as const;
export type SchadenStatus = (typeof SCHADEN_STATUS)[number];
export const SCHADEN_STATUS_TEXT: Record<SchadenStatus, string> = {
  GEMELDET: "Gemeldet",
  IN_PRUEFUNG: "In Prüfung",
  BEAUFTRAGT: "Beauftragt",
  TERMIN: "Termin steht",
  ERLEDIGT: "Erledigt",
  ABGELEHNT: "Abgelehnt / kein Mangel",
};
/** Mit diesen Status ist ein Schaden abgeschlossen; alle anderen gelten als offen. */
export const ABGESCHLOSSEN = ["ERLEDIGT", "ABGELEHNT"] as const satisfies readonly SchadenStatus[];

export const SCHADEN_MELDER = ["MIETERBEREICH", "MIETER", "VERMIETER", "HAUSVERWALTUNG", "DRITTE"] as const;
export type SchadenMelder = (typeof SCHADEN_MELDER)[number];
export const SCHADEN_MELDER_TEXT: Record<SchadenMelder, string> = {
  MIETERBEREICH: "Mieter (Mieterbereich)",
  MIETER: "Mieter (anderer Weg)",
  VERMIETER: "Vermieter",
  HAUSVERWALTUNG: "Hausverwaltung",
  DRITTE: "Dritte",
};
/** Von Hand wählbar: „Mieterbereich“ entsteht nur, wenn der Mieter dort selbst meldet. */
export const WAEHLBARE_MELDER = ["MIETER", "VERMIETER", "HAUSVERWALTUNG", "DRITTE"] as const;

/** Aufsteigend, wie der Enum im Schema (die Listen sortieren absteigend danach). */
export const DRINGLICHKEITEN = ["NORMAL", "BALD", "NOTFALL"] as const;
export type Dringlichkeit = (typeof DRINGLICHKEITEN)[number];
export const DRINGLICHKEIT_TEXT: Record<Dringlichkeit, string> = { NORMAL: "Normal", BALD: "Bald", NOTFALL: "Notfall" };

export const SCHADEN_KATEGORIEN = ["WASSER", "HEIZUNG", "ELEKTRO", "FENSTER_TUEREN", "SCHIMMEL", "GERAET", "AUSSEN", "SONSTIGES"] as const;
export type SchadenKategorie = (typeof SCHADEN_KATEGORIEN)[number];
export const SCHADEN_KATEGORIE_TEXT: Record<SchadenKategorie, string> = {
  WASSER: "Wasser und Sanitär",
  HEIZUNG: "Heizung und Warmwasser",
  ELEKTRO: "Elektro",
  FENSTER_TUEREN: "Fenster und Türen",
  SCHIMMEL: "Schimmel und Feuchte",
  GERAET: "Gerät oder Einbau",
  AUSSEN: "Außenbereich",
  SONSTIGES: "Sonstiges",
};

/** Der Anwender wählt; die App sagt nicht, wer einen Schaden zu tragen hat. */
export const KOSTENTRAEGER = ["OFFEN", "VERMIETER", "MIETER", "VERSICHERUNG", "WEG", "GETEILT"] as const;
export type Kostentraeger = (typeof KOSTENTRAEGER)[number];
export const KOSTENTRAEGER_TEXT: Record<Kostentraeger, string> = {
  OFFEN: "Noch offen",
  VERMIETER: "Vermieter",
  MIETER: "Mieter",
  VERSICHERUNG: "Versicherung",
  WEG: "WEG / Hausverwaltung",
  GETEILT: "Geteilt",
};

export const VERSICHERUNG_STATUS = ["GEMELDET", "IN_BEARBEITUNG", "REGULIERT", "ABGELEHNT"] as const;
export type VersicherungStatus = (typeof VERSICHERUNG_STATUS)[number];
export const VERSICHERUNG_STATUS_TEXT: Record<VersicherungStatus, string> = {
  GEMELDET: "Gemeldet",
  IN_BEARBEITUNG: "In Bearbeitung",
  REGULIERT: "Reguliert",
  ABGELEHNT: "Abgelehnt",
};

export const DOKUMENT_ROLLEN = ["ANGEBOT", "RECHNUNG", "SCHREIBEN", "SONSTIGES"] as const;
export type DokumentRolle = (typeof DOKUMENT_ROLLEN)[number];
export const DOKUMENT_ROLLE_TEXT: Record<DokumentRolle, string> = { ANGEBOT: "Angebot", RECHNUNG: "Rechnung", SCHREIBEN: "Schreiben", SONSTIGES: "Sonstiges" };

/** Woher eine Einnahme zum Schaden kommt (Paket „nacharbeit6“); ohne Angabe zählt sie nicht als Erstattung der Versicherung. */
export const EINNAHME_ROLLEN = ["VERSICHERUNG", "MIETER", "SONSTIGES"] as const;
export type EinnahmeRolle = (typeof EINNAHME_ROLLEN)[number];
export const EINNAHME_ROLLE_TEXT: Record<EinnahmeRolle, string> = { VERSICHERUNG: "Erstattung der Versicherung", MIETER: "Schadensersatz des Mieters", SONSTIGES: "Sonstige Einnahme" };

/** Fotos je Schaden insgesamt, je Meldung bzw. Ergänzung im Mieterbereich und davon höchstens vom Mieter. */
export const MAX_FOTOS_SCHADEN = 40;
export const MAX_FOTOS_MELDUNG = 6;
export const MAX_FOTOS_MIETER = 24;
/** Je Mietverhältnis in 24 Stunden: Meldungen bzw. Ergänzungen im Mieterbereich. */
export const MAX_MELDUNGEN_JE_TAG = 10;
export const MAX_ERGAENZUNGEN_JE_TAG = 20;

export const MAX_TITEL = 200;
export const MAX_BESCHREIBUNG = 4000;

/** Tage ohne Eintrag im Verlauf, ab denen ein offener Schaden unter „Was steht an“ erscheint. */
export const OHNE_BEWEGUNG_TAGE = 14;
