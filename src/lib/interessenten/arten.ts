// Interessenten (Paket „interessenten“): feste Listen mit Bezeichnungen und Grenzen. Reine Daten (Server und Browser).

export const INTERESSENT_STAENDE = ["ANFRAGE", "BESICHTIGUNG_GEPLANT", "BESICHTIGT", "WILL_ANMIETEN", "AUSGEWAEHLT", "VERTRAG", "ABGESAGT", "ZURUECKGEZOGEN"] as const;
export type InteressentStand = (typeof INTERESSENT_STAENDE)[number];
export const STAND_TEXT: Record<InteressentStand, string> = {
  ANFRAGE: "Anfrage",
  BESICHTIGUNG_GEPLANT: "Besichtigung geplant",
  BESICHTIGT: "besichtigt",
  WILL_ANMIETEN: "will anmieten",
  AUSGEWAEHLT: "ausgewählt",
  VERTRAG: "Vertrag geschlossen",
  ABGESAGT: "abgesagt",
  ZURUECKGEZOGEN: "zurückgezogen",
};
/** Mit diesen Ständen kommt kein Vertrag zustande; alles wird zur Löschung vorgemerkt. */
export const OHNE_VERTRAG = ["ABGESAGT", "ZURUECKGEZOGEN"] as const satisfies readonly InteressentStand[];
/** Der Vorgang ist zu Ende: keine Links mehr, nicht mehr in der Liste der offenen. */
export const BEENDET = ["VERTRAG", ...OHNE_VERTRAG] as const satisfies readonly InteressentStand[];

/** Zeitpunkte A, B, C der Orientierungshilfe der DSK (siehe ./fragen.ts). */
export const PHASEN = ["BESICHTIGUNG", "ANMIETUNG", "ENTSCHEIDUNG"] as const;
export type InteressentPhase = (typeof PHASEN)[number];
export const PHASE_TEXT: Record<InteressentPhase, { titel: string; kurz: string }> = {
  BESICHTIGUNG: { titel: "Vor der Besichtigung", kurz: "Name und eine Kontaktangabe" },
  ANMIETUNG: { titel: "Selbstauskunft bei Anmietungsinteresse", kurz: "Personen, Beruf, Einkommen, Haustiere, Insolvenz, Räumungstitel" },
  ENTSCHEIDUNG: { titel: "Nachweise und Vertragsdaten", kurz: "Nachweise, Zahlungsverhalten, Angaben für den Vertrag" },
};

export const UNTERLAGE_ARTEN = ["EINKOMMEN", "BONITAET", "KOSTENUEBERNAHME"] as const;
export type UnterlageArt = (typeof UNTERLAGE_ARTEN)[number];
export const UNTERLAGE_TEXT: Record<UnterlageArt, string> = {
  EINKOMMEN: "Einkommensnachweis",
  BONITAET: "Bonitätsnachweis",
  KOSTENUEBERNAHME: "Nachweis der Kostenübernahme",
};

/** Was beim Übernehmen als Mieter mit einem Nachweis geschieht. */
export const NACHWEIS_WAHL = ["JAHR", "DATUM", "OHNE", "NICHT"] as const;
export type NachweisWahl = (typeof NACHWEIS_WAHL)[number];

// Links
export const LINK_TAGE_VORGABE = 14;
export const LINK_TAGE_MAX = 30;
/** „läuft bald ab“: Filter der Übersicht und Erinnerung, wenn noch nichts eingegangen ist */
export const LINK_BALD_TAGE = 2;
/** So lange zeigt die Übersicht auf Wunsch abgelaufene und widerrufene Links. */
export const LINK_BEENDET_TAGE = 30;

// PIN persönlicher Links
export const PIN_STELLEN = 6;
/** So viele falsche Eingaben in Folge sperren den Link, bis die Verwaltung entsperrt oder eine neue PIN erzeugt. */
export const MAX_PIN_VERSUCHE = 5;
/** So lange gilt eine richtige Eingabe, gleitend ab der letzten Eingabe im Formular. */
export const PIN_FREIGABE_MINUTEN = 30;

// Begrenzungen des öffentlichen Wegs (je Link in der Datenbank gezählt; je Absender im Speicher, siehe Dienst)
export const MAX_SPEICHERN_JE_STUNDE = 10;
export const MAX_SPEICHERN_JE_TAG = 40;
export const MAX_OFFEN_JE_TAG = 20;
export const MAX_OFFEN_GESAMT = 100;
export const MAX_UNTERLAGEN = 5;
export const MAX_UNTERLAGE_BYTES = 10 * 1024 * 1024;
/** Fotos der Verwaltung: Der Server verkleinert sie ohnehin, begrenzt ist nur die Rohdatei (wie jeder Upload der App). */
export const MAX_UNTERLAGE_FOTO_BYTES = 25 * 1024 * 1024;
export const MAX_UNTERLAGE_SEITEN = 60;
/** künftige Vertragspartner je Interessent */
export const MAX_PERSONEN = 6;

// Fristen
/** Regelmäßig spätestens nach sechs Monaten (Orientierungshilfe der DSK, Ansprüche nach dem AGG). */
export const LOESCHFRIST_MONATE = 6;
/** Vorgabe der App: Prüfangaben und Nachweise nach Vertragsschluss */
export const PRUEFDATEN_WOCHEN_VORGABE = 4;
export const PRUEFDATEN_WOCHEN_MAX = 26;
