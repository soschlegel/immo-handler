// Fragen und Hinweise der öffentlichen Formulare (Paket „interessenten“), in eigenen Worten.
//
// Fachliche Grundlage: Datenschutzkonferenz (DSK), Orientierungshilfe „Einholung von Selbstauskünften bei Mietinteressent:innen“,
// Version 2.0, Stand Januar 2026, mit Musterfragebogen. Drei Zeitpunkte: vor der Besichtigung (A), wenn die Person die Wohnung
// anmieten will (B), nach der Entscheidung für sie (C). Neue Fragen nur, wenn die Orientierungshilfe sie zu diesem Zeitpunkt
// zulässt. Bewusst nicht gefragt wird, was in NICHT_GEFRAGT steht (auch Text der Hilfe).
//
// Keine Einwilligungen: Rechtsgrundlage ist Art. 6 Abs. 1 Buchst. f (A) bzw. Buchst. b (B, C) DSGVO, dazu die Information nach
// Art. 13 DSGVO (`datenschutzHinweis`). Die App berät nicht rechtlich.

import { euroText } from "@/lib/geld";
import { PIN_FREIGABE_MINUTEN, type InteressentPhase } from "./arten";

export const QUELLE = "Orientierungshilfe der Datenschutzkonferenz „Einholung von Selbstauskünften bei Mietinteressent:innen“, Version 2.0, Stand Januar 2026";

export const FRAGE = {
  wunschtermine: "Wann passt es Ihnen?",
  oeffentlicheStelle: "Übernimmt eine öffentliche Stelle (zum Beispiel das Jobcenter oder das Sozialamt) die Miete vollständig und zahlt sie direkt an den Vermieter?",
  einkommenBetrag: "Monatliches Nettoeinkommen oder Betrag, der nach Abzug Ihrer laufenden Belastungen für die Miete bleibt",
  haustiere: "Möchten Sie Haustiere halten, für die eine Zustimmung nötig ist?",
  insolvenz: "Läuft über Ihr Vermögen ein eröffnetes und noch nicht abgeschlossenes Insolvenzverfahren?",
  raeumungstitel: "Gab es in den letzten fünf Jahren einen Räumungstitel gegen Sie wegen einer Wohnung?",
  verzugZweiMonate: "Sind Sie im bestehenden Mietverhältnis in zwei aufeinanderfolgenden Monaten zusammen mehr als eine Monatsmiete schuldig geblieben?",
  verzugLaenger: "Sind Sie dort über mehr als zwei Monate hinweg insgesamt mindestens zwei Monatsmieten schuldig geblieben?",
  kuendigung: "Wurde Ihr letztes Mietverhältnis wegen einer erheblichen Vertragsverletzung gekündigt, die tatsächlich vorlag, und steht die Wirksamkeit der Kündigung rechtskräftig fest?",
  kuendigungWelche: "Welche Vertragsverletzung war das?",
  gruende: "Warum ist das künftig nicht mehr zu erwarten?",
} as const;

export function frageSchwelle(schwelleCent: number): string {
  return `Stehen Ihnen – bei mehreren künftigen Vertragspartnern zusammen – im Monat mindestens ${euroText(schwelleCent)} netto zur Verfügung?`;
}

export const HINWEIS = {
  haustiere: "Kleintiere, die in geschlossenen Behältnissen leben (zum Beispiel Hamster, Ziervögel oder Fische), brauchen Sie nicht anzugeben.",
  mehrerePersonen: "Bei mehreren künftigen Vertragspartnern antworten Sie bitte mit „ja“, wenn es auf mindestens eine Person zutrifft.",
  mitbewohner: "Hier zählen alle, die einziehen, auch Sie selbst. Weitere Angaben zu Personen, die nicht Vertragspartner werden, brauchen wir nicht.",
  notfall: "Freiwillig. Bitte tragen Sie nur jemanden ein, der damit einverstanden ist.",
  bank: "Für die Rückzahlung der Kaution und von Guthaben aus Abrechnungen.",
  gruende: "Diese Angabe ist freiwillig. Sie können hier erklären, was sich geändert hat.",
} as const;

export const HINWEIS_UNTERLAGEN = {
  EINKOMMEN: "Eine Kopie genügt: Lohn- oder Gehaltsabrechnung, Kontoauszug oder Einkommensteuerbescheid. Was dafür nicht nötig ist, dürfen Sie schwärzen.",
  BONITAET: "Bitte nur eine Auskunft, die ausdrücklich für die Anmietung einer Wohnung gedacht ist – nicht die umfassende Auskunft, die Sie über alle zu Ihnen gespeicherten Daten verlangen können.",
  // Kein Bestandteil des Musterfragebogens und keine Frage, nur ein Hinweis zum Weg: Die Stelle entscheidet erst, wenn sie die Wohnung kennt
  // (src/lib/schreiben/mietangebot.ts). Die Orientierungshilfe verlangt weiter nur den Nachweis der Stelle selbst.
  KOSTENUEBERNAHME: "Bescheid, Bestätigung oder Zusicherung der öffentlichen Stelle, dass sie die Miete übernimmt und direkt zahlt. Dafür legen Sie dort das Mietangebot vor, das Sie vom Vermieter bekommen. Haben Sie noch keines, fragen Sie ihn danach. Zahlt die Stelle die Miete vollständig und direkt, genügt dieser Nachweis: Einkommen und Bonität brauchen Sie dann nicht nachzuweisen. Was dafür nicht nötig ist, dürfen Sie schwärzen.",
} as const;

export const NICHT_SCHICKEN = "Bitte laden Sie keine Ausweiskopie, keine Bescheinigung Ihres bisherigen Vermieters über Mietschulden und keine umfassende Auskunft einer Auskunftei hoch.";

export const PFLICHT_HINWEIS = "Sie sind nicht verpflichtet, diese Fragen vorab zu beantworten. Nur mit * gekennzeichnete Felder brauchen wir zum Speichern.";
export const KEINE_WEITEREN = "Bitte schicken Sie keine weiteren Unterlagen: Was zu diesem Zeitpunkt nicht nötig ist, dürfen wir nicht verwenden.";

/** Einleitung je Phase; `offen` = Link ohne Bezug zu einer Person (Aushang, Anzeige). */
export function einleitung(phase: InteressentPhase, offen: boolean): string {
  if (phase === "BESICHTIGUNG") {
    return offen
      ? "Sie möchten diese Mietsache besichtigen? Für einen Termin brauchen wir nur Ihren Namen und einen Weg, Sie zu erreichen."
      : "Für einen Besichtigungstermin brauchen wir nur Ihren Namen und einen Weg, Sie zu erreichen.";
  }
  if (phase === "ANMIETUNG") return "Sie haben gesagt, dass Sie diese Mietsache mieten möchten. Dafür bitten wir Sie um einige Angaben.";
  return "Wir möchten Ihnen diese Mietsache vermieten. Für den Vertrag brauchen wir noch Nachweise und einige Angaben.";
}

/** Was die App bewusst nicht fragt (Hilfe). */
export const NICHT_GEFRAGT = [
  "Familienstand, Heiratsabsichten, Schwangerschaft und Kinderwunsch",
  "Religion, Herkunft und Staatsangehörigkeit",
  "Vorstrafen und Ermittlungsverfahren",
  "Mitgliedschaft in einer Partei oder in einem Mieterverein",
  "wie lange ein Arbeitsverhältnis schon besteht",
  "wofür monatliche Belastungen entstehen (zum Beispiel Unterhalt oder Kredite)",
  "Name und Kontaktdaten früherer Vermieter",
  "eine Bescheinigung über Mietschuldenfreiheit",
  "eine Kopie des Ausweises",
] as const;

/** Tabelle der Hilfe: was wann gefragt wird. */
export const FRAGEN_JE_PHASE: Record<InteressentPhase, readonly string[]> = {
  BESICHTIGUNG: ["Name und Vorname", "mindestens eine Kontaktangabe: Anschrift, Telefon oder E-Mail", "freiwillig: wann eine Besichtigung passt"],
  ANMIETUNG: [
    "Namen der künftigen Vertragspartner, Beruf und Arbeitgeber",
    "Zahl der einziehenden Erwachsenen und Kinder",
    "ob eine öffentliche Stelle die Miete vollständig und direkt zahlt (dann keine Frage zum Einkommen)",
    "Einkommen: Betrag je Person oder nur, ob ein von Ihnen genannter Betrag zusammen erreicht wird",
    "Haustiere, die eine Zustimmung brauchen (entfällt, wenn Sie Tiere ohnehin erlauben)",
    "laufendes Insolvenzverfahren und Räumungstitel der letzten fünf Jahre (je ja oder nein)",
  ],
  ENTSCHEIDUNG: [
    "Nachweis über das Einkommen und eine für die Anmietung gedachte Bonitätsauskunft bzw. der Nachweis der Kostenübernahme",
    "erhebliche Mietrückstände im bestehenden Mietverhältnis (zwei Fragen, je ja oder nein)",
    "festgestellte Kündigung des letzten Mietverhältnisses wegen einer erheblichen Vertragsverletzung, mit Gelegenheit zur Erklärung",
    "Vertragsdaten: Anrede, voller Name, Geburtsdatum, bisherige Anschrift, Telefon, E-Mail, Bankverbindung",
    "freiwillig: ein Notfallkontakt",
  ],
};

export interface HinweisAbsatz {
  titel: string;
  text: string;
}

/** Information nach Art. 13 DSGVO in kurzer Form. */
export function datenschutzHinweis(phase: InteressentPhase, verantwortliche: readonly { name: string; anschrift: string; kontakt: string | null }[], mitPin = false): HinweisAbsatz[] {
  const zweck: Record<InteressentPhase, string> = {
    BESICHTIGUNG: "Wir verwenden Ihre Angaben, um einen Besichtigungstermin zu vereinbaren. Rechtsgrundlage ist unser berechtigtes Interesse daran (Art. 6 Abs. 1 Buchst. f DSGVO).",
    ANMIETUNG: "Wir verwenden Ihre Angaben, um auf Ihre Anfrage hin über einen Mietvertrag zu entscheiden. Rechtsgrundlage sind vorvertragliche Maßnahmen (Art. 6 Abs. 1 Buchst. b DSGVO).",
    ENTSCHEIDUNG: "Wir verwenden Ihre Angaben, um den Mietvertrag mit Ihnen vorzubereiten und zu schließen. Rechtsgrundlage sind vorvertragliche Maßnahmen und der Vertrag (Art. 6 Abs. 1 Buchst. b DSGVO).",
  };
  const dauer =
    phase === "ENTSCHEIDUNG"
      ? "Kommt der Vertrag zustande, nehmen wir Ihre Angaben und Nachweise zu den Unterlagen des Mietverhältnisses: die Selbstauskunft für dessen Dauer, Nachweise in der Regel bis ein Jahr nach Mietbeginn. Kommt kein Vertrag zustande, löschen wir alles, sobald es nicht mehr nötig ist, in der Regel spätestens sechs Monate nach der Absage."
      : (phase === "ANMIETUNG" ? "Kommt der Vertrag zustande, nehmen wir Ihre Selbstauskunft für die Dauer des Mietverhältnisses zu dessen Unterlagen. " : "") +
        "Kommt kein Vertrag zustande, löschen wir Ihre Angaben, sobald sie nicht mehr nötig sind, in der Regel spätestens sechs Monate nach der Absage.";
  return [
    { titel: "Wer verantwortlich ist", text: verantwortliche.map((v) => [v.name, v.anschrift.replace(/\s*\n\s*/g, ", "), v.kontakt].filter(Boolean).join(", ")).join("; ") },
    { titel: "Wofür und auf welcher Grundlage", text: zweck[phase] },
    { titel: "Wer die Angaben bekommt", text: "Nur der Vermieter und wer für ihn die Verwaltung übernimmt. Eine automatische Entscheidung gibt es nicht." },
    { titel: "Wie lange", text: dauer },
    ...(mitPin ? [{ titel: "Cookie", text: `Damit Sie die PIN nicht bei jedem Schritt neu eingeben müssen, speichert Ihr Browser ein Cookie, das nur für diesen Link gilt und ${PIN_FREIGABE_MINUTEN} Minuten nach Ihrer letzten Eingabe abläuft. Es ist technisch notwendig und enthält keine Angaben über Sie.` }] : []),
    {
      titel: "Ihre Rechte",
      text: "Sie können Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung und eine Kopie Ihrer Daten verlangen" + (phase === "BESICHTIGUNG" ? ", der Verarbeitung widersprechen" : "") + " und sich bei einer Datenschutz-Aufsichtsbehörde beschweren.",
    },
    { titel: "Was wir jetzt nicht fragen", text: "Dieses Formular stellt nur die Fragen, die zu diesem Zeitpunkt nötig sind. Unzulässige Fragen müssen Sie niemandem beantworten." },
  ];
}
