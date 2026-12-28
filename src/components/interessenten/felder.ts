// Felder, Vorbelegungen und Anzeige-Helfer der Interessenten (Namen wie in src/server/dienste/interessenten-schemata.ts).

import type { FeldDefinition } from "@/components/formular/typen";
import type { AbzeichenTon } from "@/components/ui/abzeichen";
import { formatiereDatum } from "@/lib/datum";
import { centZuEingabe } from "@/lib/geld";
import { INTERESSENT_STAENDE, LINK_TAGE_MAX, LINK_TAGE_VORGABE, PIN_STELLEN, STAND_TEXT, type InteressentPhase, type InteressentStand } from "@/lib/interessenten/arten";
import { istBeendet } from "@/lib/interessenten/regeln";
import { EINKOMMENS_FRAGE_TEXT, EINKOMMENS_FRAGEN } from "@/lib/neuvermietung/angebot";
import type { PersonFeldDefinition } from "./personen-felder";

export const STAND_OPTIONEN = INTERESSENT_STAENDE.map((s) => ({ wert: s, text: STAND_TEXT[s] }));
export const STAND_TON: Record<InteressentStand, AbzeichenTon> = {
  ANFRAGE: "warnung",
  BESICHTIGUNG_GEPLANT: "akzent",
  BESICHTIGT: "akzent",
  WILL_ANMIETEN: "akzent",
  AUSGEWAEHLT: "erfolg",
  VERTRAG: "erfolg",
  ABGESAGT: "neutral",
  ZURUECKGEZOGEN: "neutral",
};

/** „12.01.2027, 17:30 Uhr“ */
export function besichtigungText(i: { besichtigungAm: Date | null; besichtigungUm: string | null }): string {
  return i.besichtigungAm ? [formatiereDatum(i.besichtigungAm), i.besichtigungUm && `${i.besichtigungUm} Uhr`].filter(Boolean).join(", ") : "";
}

export const PERSON_FELDER_VERWALTUNG: PersonFeldDefinition[] = [
  { name: "vorname", beschriftung: "Vorname", pflicht: true },
  { name: "name", beschriftung: "Name", pflicht: true },
  { name: "telefon", beschriftung: "Telefon", typ: "tel" },
  { name: "email", beschriftung: "E-Mail", typ: "email" },
  { name: "anschrift", beschriftung: "Bisherige Anschrift", breit: true },
  { name: "anrede", beschriftung: "Anrede", typ: "anrede" },
];
/** erst nach der Entscheidung (Orientierungshilfe der DSK) */
export const PERSON_FELDER_VERTRAG: PersonFeldDefinition[] = [...PERSON_FELDER_VERWALTUNG, { name: "geburtsdatum", beschriftung: "Geburtsdatum", typ: "datum" }];

export const NOTIZ_FELD: FeldDefinition = { name: "notiz", beschriftung: "Interne Notiz", typ: "textbereich", breit: true, abschnitt: "Weiteres", hinweis: "Sieht nur die Verwaltung. Bitte nichts festhalten, was Sie nicht fragen dürften, und keine Bewertungen von Personen." };
export const ANZAHL_FELDER: FeldDefinition[] = [
  { name: "erwachsene", beschriftung: "Einziehende Erwachsene", typ: "zahl", abschnitt: "Wer zieht ein?" },
  { name: "kinder", beschriftung: "Einziehende Kinder", typ: "zahl" },
];
export const VERTRAG_FELDER: FeldDefinition[] = [
  { name: "iban", beschriftung: "IBAN", abschnitt: "Bankverbindung", breit: true, hinweis: "Für Guthaben und die Rückzahlung der Kaution." },
  { name: "kontoinhaber", beschriftung: "Kontoinhaber", breit: true },
  { name: "notfallName", beschriftung: "Name", abschnitt: "Notfallkontakt" },
  { name: "notfallTelefon", beschriftung: "Telefon", typ: "tel" },
  { name: "notfallBeziehung", beschriftung: "Beziehung", breit: true },
];

const TERMIN = { feld: "stand", werte: ["BESICHTIGUNG_GEPLANT"] };
export const STAND_FELDER: FeldDefinition[] = [
  { name: "stand", beschriftung: "Stand", typ: "auswahl", optionen: STAND_OPTIONEN, breit: true, hinweis: "Einen Vertrag trägt „Als Mieter übernehmen“ ein. Nach einer Absage oder einem Rückzug merkt die App den Eintrag zum Löschen vor, offene Links werden ungültig." },
  { name: "besichtigungAm", beschriftung: "Tag der Besichtigung", typ: "datum", pflicht: true, nurWenn: TERMIN, hinweis: "Dazu entsteht eine Aufgabe an der Einheit." },
  { name: "besichtigungUm", beschriftung: "Uhrzeit", platzhalter: "17:30", nurWenn: TERMIN },
  { name: "verlaufNotiz", beschriftung: "Notiz zum Verlauf", typ: "textbereich", breit: true, hinweis: "Nur für die Verwaltung." },
];

/** Stand schon beim Anlegen: nur offene */
export const ANLAGE_STAND_FELDER: FeldDefinition[] = [
  { name: "stand", beschriftung: "Stand", typ: "auswahl", abschnitt: "Stand der Anfrage", optionen: STAND_OPTIONEN.filter((o) => !istBeendet(o.wert)), breit: true },
  { name: "besichtigungAm", beschriftung: "Tag der Besichtigung", typ: "datum", pflicht: true, nurWenn: TERMIN, hinweis: "Dazu entsteht eine Aufgabe an der Einheit." },
  { name: "besichtigungUm", beschriftung: "Uhrzeit", platzhalter: "17:30", nurWenn: TERMIN },
];
/** erst ab „will anmieten“ (Orientierungshilfe der DSK) */
export const AMT_FELD: FeldDefinition = { name: "amtZahlt", beschriftung: "Eine öffentliche Stelle soll die Miete zahlen (Jobcenter, Sozialamt)", typ: "schalter", breit: true, hinweis: "Zeigt am Interessenten die Schritte bis zur Kostenübernahme." };

export interface LinkVorgabenText {
  zimmer: boolean;
  flaeche: boolean;
  kaltmieteCent: number | null;
  nebenkostenCent: number | null;
  schwelleCent: number | null;
  schwelleVorgeschlagen: boolean;
  einkommenArt: "SCHWELLE" | "BETRAG";
  tiereErlaubt: boolean;
  anschriftZeigen: boolean;
  zimmerZeigen: boolean;
  flaecheZeigen: boolean;
}

/** Felder des Dialogs „Link erzeugen“ je Phase; eine PIN gibt es nur für persönliche Links. */
export function linkFelder(phase: InteressentPhase, v: LinkVorgabenText, persoenlich = false): FeldDefinition[] {
  return [
    ...(phase === "ANMIETUNG"
      ? ([
          { name: "einkommenArt", beschriftung: "Wie wird nach dem Einkommen gefragt?", typ: "auswahl", breit: true, optionen: EINKOMMENS_FRAGEN.map((e) => ({ wert: e, text: EINKOMMENS_FRAGE_TEXT[e] })), hinweis: "Zahlt eine öffentliche Stelle die Miete vollständig und direkt, entfällt die Frage von selbst." },
          { name: "schwelle", beschriftung: "Betrag im Monat (netto)", typ: "euro", pflicht: true, breit: true, nurWenn: { feld: "einkommenArt", werte: ["SCHWELLE"] }, hinweis: v.schwelleCent ? (v.schwelleVorgeschlagen ? "Vorschlag: das Dreifache der Warmmiete aus dem Angebot. Bitte selbst entscheiden." : "Aus dem Angebot der Neuvermietung.") : "Zum Beispiel ein Vielfaches der Warmmiete. Bitte selbst entscheiden." },
          { name: "tiereErlaubt", beschriftung: "Haustiere sind ohnehin erlaubt", typ: "schalter", breit: true, hinweis: "Dann wird nicht nach Tieren gefragt." },
        ] satisfies FeldDefinition[])
      : []),
    ...(phase === "ENTSCHEIDUNG" ? ([{ name: "oeffentlicheStelle", beschriftung: "Eine öffentliche Stelle zahlt die Miete vollständig und direkt", typ: "schalter", breit: true, hinweis: "Dann wird nur der Nachweis der Kostenübernahme erbeten, kein Einkommens- und kein Bonitätsnachweis. Ohne Haken nimmt der Link alle drei an, sobald am Interessenten steht, dass eine öffentliche Stelle zahlen soll." }] satisfies FeldDefinition[]) : []),
    { name: "anschrift", beschriftung: "Anschrift der Einheit zeigen", typ: "schalter", breit: true, hinweis: "Sonst steht nur der Ort da." },
    ...(v.zimmer ? ([{ name: "zimmer", beschriftung: "Zimmerzahl zeigen", typ: "schalter" }] satisfies FeldDefinition[]) : []),
    ...(v.flaeche ? ([{ name: "flaeche", beschriftung: "Wohnfläche zeigen", typ: "schalter" }] satisfies FeldDefinition[]) : []),
    { name: "kaltmiete", beschriftung: "Kaltmiete zeigen", typ: "euro", hinweis: "leer = nicht zeigen" },
    { name: "nebenkosten", beschriftung: "Nebenkosten zeigen", typ: "euro", hinweis: "leer = nicht zeigen" },
    { name: "tage", beschriftung: "Gültig für Tage", typ: "zahl", hinweis: `höchstens ${LINK_TAGE_MAX}` },
    ...(persoenlich
      ? ([
          {
            name: "mitPin",
            beschriftung: "Mit PIN schützen",
            typ: "schalter",
            breit: true,
            hinweis: `${phase === "ENTSCHEIDUNG" ? "Empfohlen: Hier werden Nachweise und Bankdaten eingegeben. " : ""}Die App erzeugt ${PIN_STELLEN} Ziffern, die Sie auf einem anderen Weg weitergeben als den Link.`,
          },
        ] satisfies FeldDefinition[])
      : []),
  ];
}

export function linkWerte(phase: InteressentPhase, v: LinkVorgabenText, oeffentlicheStelle = false): Record<string, string> {
  return {
    einkommenArt: v.einkommenArt,
    tiereErlaubt: v.tiereErlaubt ? "ja" : "nein",
    schwelle: v.schwelleCent === null ? "" : centZuEingabe(v.schwelleCent),
    // Den offenen Link bekommt jeder; die genaue Anschrift ist dort eine bewusste Entscheidung.
    anschrift: phase !== "BESICHTIGUNG" && v.anschriftZeigen ? "ja" : "nein",
    zimmer: v.zimmerZeigen ? "ja" : "nein",
    flaeche: v.flaecheZeigen ? "ja" : "nein",
    kaltmiete: v.kaltmieteCent === null ? "" : centZuEingabe(v.kaltmieteCent),
    nebenkosten: v.nebenkostenCent === null ? "" : centZuEingabe(v.nebenkostenCent),
    oeffentlicheStelle: oeffentlicheStelle ? "ja" : "nein",
    tage: String(LINK_TAGE_VORGABE),
    mitPin: "nein",
  };
}

