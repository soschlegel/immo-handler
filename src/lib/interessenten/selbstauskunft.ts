// Selbstauskunft eines Mieters als Niederschrift (Paket „interessenten“): Beim Übernehmen ins Mietverhältnis werden die Antworten aus
// den Formularen vor dem Vertrag zu einem Dokument; am Interessenten stehen sie danach nicht mehr. Reine Funktion: jede gestellte Frage
// im Wortlaut des Formulars mit der Antwort, auch „keine Angabe“. Nichts wird bewertet oder ergänzt.
//
// Beispiel: Zeile [„Läuft über Ihr Vermögen ein eröffnetes …“, „nein“].

import { formatiereDatum, formatiereZeitpunkt } from "@/lib/datum";
import { euroText } from "@/lib/geld";
import { formatiereIban } from "@/lib/iban";
import type { AngabenAnmietung, AngabenEntscheidung } from "./angaben";
import { PHASE_TEXT, UNTERLAGE_TEXT, type UnterlageArt } from "./arten";
import { FRAGE, frageSchwelle } from "./fragen";
import type { LinkEinstellungen } from "./link";
import { personName } from "./regeln";

export const SELBSTAUSKUNFT_VORLAGE = { version: "1.0", stand: "25.12.2026" } as const;
export const KEINE_ANGABE = "keine Angabe";

interface Eingabe<T> {
  daten: T;
  einstellungen: LinkEinstellungen;
  /** Link erzeugt, zuletzt gespeichert, Zahl der Speicherungen */
  linkVom: Date;
  gespeichertAm: Date;
  fassungen: number;
}

export interface SelbstauskunftQuelle {
  /** „Wohnung Seeweg 1, 12345 Berlin“ */
  mietsache: string;
  anmietung: Eingabe<AngabenAnmietung> | null;
  entscheidung: Eingabe<AngabenEntscheidung> | null;
  nachweise: { art: UnterlageArt; hochgeladenAm: Date }[];
}

export interface Niederschrift {
  titel: string;
  /** Tag der letzten Angabe */
  datum: Date;
  einleitung: string;
  abschnitte: { titel: string; hinweis?: string; zeilen: [string, string][] }[];
}

const text = (w: string | null) => w ?? KEINE_ANGABE;
const jaNein = (w: boolean | null) => (w === null ? KEINE_ANGABE : w ? "ja" : "nein");
const zahl = (w: number | null) => (w === null ? KEINE_ANGABE : String(w));
const stand = (e: Eingabe<unknown>) => `Link vom ${formatiereZeitpunkt(e.linkVom)} Uhr, ${e.fassungen}× gespeichert, zuletzt am ${formatiereZeitpunkt(e.gespeichertAm)} Uhr.`;
/** Überschrift je Person nur, wenn es mehrere gibt. */
const vor = (i: number, n: number) => (n > 1 ? `${i + 1}. Person: ` : "");

function anmietung(e: Eingabe<AngabenAnmietung>): Niederschrift["abschnitte"] {
  const { daten: a, einstellungen: s } = e;
  const betrag = s.einkommenArt === "BETRAG";
  const entfallen = "entfallen, weil eine öffentliche Stelle zahlt";
  const schwelle = a.schwelleCent ?? s.schwelleCent;
  return [
    {
      titel: PHASE_TEXT.ANMIETUNG.titel,
      hinweis: stand(e),
      zeilen: [
        [FRAGE.oeffentlicheStelle, jaNein(a.oeffentlicheStelle)],
        ...a.personen.flatMap((p, i): [string, string][] => [
          [`${vor(i, a.personen.length)}Künftiger Vertragspartner`, personName(p) || KEINE_ANGABE],
          [`${vor(i, a.personen.length)}Derzeit ausgeübter Beruf`, text(p.beruf)],
          [`${vor(i, a.personen.length)}Derzeitiger Arbeitgeber`, text(p.arbeitgeber)],
          ...(betrag ? [[`${vor(i, a.personen.length)}${FRAGE.einkommenBetrag}`, a.oeffentlicheStelle ? entfallen : p.einkommenCent === null ? KEINE_ANGABE : euroText(p.einkommenCent)] as [string, string]] : []),
        ]),
        ...(!betrag && schwelle !== null ? [[frageSchwelle(schwelle), a.oeffentlicheStelle ? entfallen : jaNein(a.schwelleErreicht)] as [string, string]] : []),
        ["Wer zieht ein? Zahl der Erwachsenen", zahl(a.erwachsene)],
        ["Wer zieht ein? Zahl der Kinder", zahl(a.kinder)],
        ...(s.haustiereFragen ? ([[FRAGE.haustiere, jaNein(a.haustiere)], ...(a.haustiere ? [["Welche Tiere?", text(a.haustiereWelche)]] : [])] as [string, string][]) : []),
        [FRAGE.insolvenz, jaNein(a.insolvenz)],
        [FRAGE.raeumungstitel, jaNein(a.raeumungstitel)],
      ],
    },
    {
      titel: "Was das Formular gefragt hat",
      zeilen: [
        ["Frage nach dem Einkommen", betrag ? "nach dem Betrag je künftigem Vertragspartner" : schwelle === null ? "nicht gestellt" : `nur, ob ${euroText(schwelle)} im Monat zusammen erreicht werden`],
        ["Frage nach Haustieren", s.haustiereFragen ? "gestellt" : "nicht gestellt"],
      ],
    },
  ];
}

function entscheidung(e: Eingabe<AngabenEntscheidung>): Niederschrift["abschnitte"] {
  const a = e.daten;
  const n = a.personen.length;
  return [
    {
      titel: PHASE_TEXT.ENTSCHEIDUNG.titel,
      hinweis: stand(e),
      zeilen: [
        ...a.personen.flatMap((p, i): [string, string][] => [
          [`${vor(i, n)}Mieter`, `${p.anrede === "HERR" ? "Herr " : p.anrede === "FRAU" ? "Frau " : ""}${personName(p)}`],
          [`${vor(i, n)}Geburtsdatum`, p.geburtsdatum ? formatiereDatum(new Date(`${p.geburtsdatum}T00:00:00Z`)) : KEINE_ANGABE],
          [`${vor(i, n)}Bisherige Anschrift`, text(p.anschrift)],
          [`${vor(i, n)}Telefon`, text(p.telefon)],
          [`${vor(i, n)}E-Mail`, text(p.email)],
        ]),
        ["IBAN", a.iban ? formatiereIban(a.iban) : KEINE_ANGABE],
        ["Kontoinhaber", text(a.kontoinhaber)],
        ["Notfallkontakt (freiwillig)", [a.notfallName, a.notfallBeziehung, a.notfallTelefon].filter(Boolean).join(", ") || KEINE_ANGABE],
        [FRAGE.verzugZweiMonate, jaNein(a.verzugZweiMonate)],
        [FRAGE.verzugLaenger, jaNein(a.verzugLaenger)],
        [FRAGE.kuendigung, jaNein(a.kuendigung)],
        ...(a.kuendigung ? [[FRAGE.kuendigungWelche, text(a.kuendigungWelche)] as [string, string]] : []),
        ...(a.verzugZweiMonate || a.verzugLaenger || a.kuendigung ? [[FRAGE.gruende, text(a.gruende)] as [string, string]] : []),
      ],
    },
  ];
}

/** Niederschrift; null, wenn weder zur Anmietung noch nach der Entscheidung etwas angegeben wurde. */
export function selbstauskunft(q: SelbstauskunftQuelle): Niederschrift | null {
  const zeiten = [q.anmietung, q.entscheidung].flatMap((e) => (e ? [e.gespeichertAm.getTime()] : []));
  if (zeiten.length === 0) return null;
  const datum = new Date(Math.max(...zeiten));
  return {
    titel: `Selbstauskunft vom ${formatiereZeitpunkt(datum).slice(0, 10)}`,
    datum,
    einleitung: `Niederschrift der Angaben, die vor Abschluss des Mietvertrags über persönliche Links zur Mietsache ${q.mietsache} gemacht wurden. Fragen im Wortlaut der Formulare, Antworten wie eingegeben und nicht geprüft.`,
    abschnitte: [
      ...(q.anmietung ? anmietung(q.anmietung) : []),
      ...(q.entscheidung ? entscheidung(q.entscheidung) : []),
      {
        titel: "Vorgelegte Nachweise",
        hinweis: "Nur Art und Zeitpunkt des Hochladens; der Inhalt steht nicht in dieser Niederschrift.",
        zeilen: q.nachweise.length ? q.nachweise.map((u): [string, string] => [UNTERLAGE_TEXT[u.art], `hochgeladen am ${formatiereZeitpunkt(u.hochgeladenAm)} Uhr`]) : [["Nachweise", "keine"]],
      },
    ],
  };
}
