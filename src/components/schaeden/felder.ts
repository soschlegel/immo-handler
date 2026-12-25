// Felder, Vorbelegungen und Anzeige-Helfer der Schäden (Namen wie in src/server/dienste/schaeden-schemata.ts).

import type { FeldDefinition } from "@/components/formular/typen";
import type { AbzeichenTon } from "@/components/ui/abzeichen";
import type { AuswahlOption } from "@/components/ui/auswahl";
import { datumZuEingabe, formatiereDatum } from "@/lib/datum";
import { KATEGORIE_BEZEICHNUNG, type BuchungsKategorie } from "@/lib/finanzen";
import { centZuEingabe, euroText } from "@/lib/geld";
import { KONTAKT_ROLLE_BEZEICHNUNG, kontaktAnzeigeName, type KontaktRolle } from "@/lib/kontakt-rolle";
import { gewerkeText, type HandwerkerAngebot } from "@/lib/kontakte/gewerk";
import {
  DOKUMENT_ROLLE_TEXT,
  DOKUMENT_ROLLEN,
  DRINGLICHKEIT_TEXT,
  DRINGLICHKEITEN,
  EINNAHME_ROLLE_TEXT,
  EINNAHME_ROLLEN,
  KOSTENTRAEGER,
  KOSTENTRAEGER_TEXT,
  SCHADEN_KATEGORIE_TEXT,
  SCHADEN_KATEGORIEN,
  SCHADEN_MELDER_TEXT,
  SCHADEN_STATUS,
  SCHADEN_STATUS_TEXT,
  VERSICHERUNG_STATUS,
  VERSICHERUNG_STATUS_TEXT,
  WAEHLBARE_MELDER,
  type Dringlichkeit,
  type SchadenStatus,
} from "@/lib/schaeden/arten";
import { KOSTEN_ART_TEXT, KOSTEN_ARTEN } from "@/lib/schaeden/schreiben";

const optionen = <T extends string>(werte: readonly T[], texte: Record<T, string>): AuswahlOption[] => werte.map((w) => ({ wert: w, text: texte[w] }));

export const STATUS_OPTIONEN = optionen(SCHADEN_STATUS, SCHADEN_STATUS_TEXT);
/** Dringendste zuerst. */
export const DRINGLICHKEIT_OPTIONEN = optionen([...DRINGLICHKEITEN].reverse(), DRINGLICHKEIT_TEXT);
export const KATEGORIE_OPTIONEN = optionen(SCHADEN_KATEGORIEN, SCHADEN_KATEGORIE_TEXT);
export const MELDER_OPTIONEN = optionen(WAEHLBARE_MELDER, SCHADEN_MELDER_TEXT);

export const STATUS_TON: Record<SchadenStatus, AbzeichenTon> = {
  GEMELDET: "warnung",
  IN_PRUEFUNG: "akzent",
  BEAUFTRAGT: "akzent",
  TERMIN: "akzent",
  ERLEDIGT: "erfolg",
  ABGELEHNT: "neutral",
};
export const DRINGLICHKEIT_TON: Record<Dringlichkeit, AbzeichenTon> = { NORMAL: "neutral", BALD: "warnung", NOTFALL: "fehler" };

interface Stand {
  titel: string;
  beschreibung: string | null;
  raum: string | null;
  gemeldetAm: Date;
  gemeldetVon: string;
  dringlichkeit: string;
  kategorie: string;
  mietverhaeltnisId: string | null;
}

export function schadenWerte(s: Stand): Record<string, string> {
  return {
    titel: s.titel,
    beschreibung: s.beschreibung ?? "",
    raum: s.raum ?? "",
    gemeldetAm: datumZuEingabe(s.gemeldetAm),
    gemeldetVon: s.gemeldetVon,
    dringlichkeit: s.dringlichkeit,
    kategorie: s.kategorie,
    mietverhaeltnisId: s.mietverhaeltnisId ?? "",
  };
}

/** Einordnung einer Meldung aus dem Mieterbereich: Der Text des Mieters bleibt fest und geht versteckt mit. */
export const EINORDNUNG_FELDER: FeldDefinition[] = [
  { name: "dringlichkeit", beschriftung: "Dringlichkeit", typ: "auswahl", optionen: DRINGLICHKEIT_OPTIONEN },
  { name: "kategorie", beschriftung: "Kategorie", typ: "auswahl", optionen: KATEGORIE_OPTIONEN },
];

export function verlaufFelder(vomMieter: boolean): FeldDefinition[] {
  return [
    { name: "status", beschriftung: "Neuer Status", typ: "auswahl", optionen: STATUS_OPTIONEN, leer: "unverändert", breit: true, hinweis: vomMieter ? "Den Wechsel sieht der Mieter im Mieterbereich." : undefined },
    { name: "notiz", beschriftung: "Interne Notiz", typ: "textbereich", breit: true, hinweis: vomMieter ? "Sieht der Mieter nicht." : undefined },
    ...(vomMieter ? [{ name: "mitteilung", beschriftung: "Mitteilung an den Mieter", typ: "textbereich" as const, breit: true, hinweis: "Steht im Mieterbereich bei seiner Meldung; dort sieht er auch einen Hinweis auf Neues. Es geht keine E-Mail hinaus." }] : []),
  ];
}

const NEU = { feld: "kontaktId", werte: ["neu"] };

export interface HandwerkerWahl extends HandwerkerAngebot {
  allgemein: boolean;
}

/** „Rohr & Warm (Handwerker · Sanitär/Heizung · bevorzugt)“, dazu woher: allgemein oder nicht mehr am Objekt. */
function handwerkerText(k: HandwerkerWahl): string {
  const rolle = KONTAKT_ROLLE_BEZEICHNUNG[k.rolle as KontaktRolle] ?? k.rolle;
  const ort = k.amObjekt ? null : k.allgemein ? "allgemein" : "nicht mehr an diesem Objekt";
  return `${k.firma || kontaktAnzeigeName(k)} (${[rolle, gewerkeText(k.gewerke), k.bevorzugt && "bevorzugt", ort].filter(Boolean).join(" · ")})`;
}

/** `kontakte` in der Reihenfolge des Angebots (`sortiereHandwerker`). */
export function vorgangFelder(kontakte: HandwerkerWahl[], vomMieter: boolean): FeldDefinition[] {
  return [
    {
      name: "kontaktId",
      beschriftung: "Handwerker",
      typ: "auswahl",
      breit: true,
      leer: "noch niemand",
      optionen: [...kontakte.map((k) => ({ wert: k.id, text: handwerkerText(k) })), { wert: "neu", text: "Neuen Kontakt anlegen …" }],
      hinweis: "Bevorzugte mit passendem Gewerk zuerst, dann die übrigen Kontakte des Objekts, zuletzt allgemeine. Ein neuer Kontakt gehört zu diesem Objekt.",
    },
    { name: "neuFirma", beschriftung: "Firma", nurWenn: NEU },
    { name: "neuName", beschriftung: "Ansprechpartner", nurWenn: NEU },
    { name: "neuTelefon", beschriftung: "Telefon", typ: "tel", nurWenn: NEU },
    { name: "neuAnschrift", beschriftung: "Anschrift", typ: "textbereich", breit: true, nurWenn: NEU, hinweis: "Steht im Auftrag im Anschriftfeld." },
    { name: "beauftragtAm", beschriftung: "Beauftragt am", typ: "datum" },
    { name: "kostenschaetzung", beschriftung: "Kostenschätzung", typ: "euro" },
    { name: "terminAm", beschriftung: "Termin", typ: "datum", breit: true, hinweis: vomMieter ? "Tag und Zeitfenster sieht der Mieter an seiner Meldung, nicht aber, wer kommt." : undefined },
    { name: "terminVon", beschriftung: "von", platzhalter: "08:00" },
    { name: "terminBis", beschriftung: "bis", platzhalter: "10:00" },
    { name: "status", beschriftung: "Status danach", typ: "auswahl", optionen: STATUS_OPTIONEN, leer: "unverändert", breit: true },
  ];
}

export function vorgangWerte(s: { kontaktId: string | null; beauftragtAm: Date | null; terminAm: Date | null; terminVon: string | null; terminBis: string | null; kostenschaetzungCent: number | null }): Record<string, string> {
  return {
    kontaktId: s.kontaktId ?? "",
    beauftragtAm: datumZuEingabe(s.beauftragtAm),
    terminAm: datumZuEingabe(s.terminAm),
    terminVon: s.terminVon ?? "",
    terminBis: s.terminBis ?? "",
    kostenschaetzung: s.kostenschaetzungCent === null ? "" : centZuEingabe(s.kostenschaetzungCent),
  };
}

const FORDERUNG = { feld: "kostentraeger", werte: ["MIETER", "GETEILT"] };
export const KOSTENTRAEGER_FELDER: FeldDefinition[] = [
  { name: "kostentraeger", beschriftung: "Wer trägt die Kosten?", typ: "auswahl", optionen: optionen(KOSTENTRAEGER, KOSTENTRAEGER_TEXT), breit: true, hinweis: "Ihre Entscheidung – die App bewertet nicht, wer den Schaden zu tragen hat." },
  { name: "kostentraegerNotiz", beschriftung: "Notiz", typ: "textbereich", breit: true },
  { name: "forderung", beschriftung: "Forderung an den Mieter (Vormerkung)", typ: "euro", nurWenn: FORDERUNG, breit: true, hinweis: "Nur eine Notiz: Es entsteht keine Buchung und kein Schreiben." },
  { name: "forderungNotiz", beschriftung: "Notiz zur Forderung", typ: "textbereich", nurWenn: FORDERUNG, breit: true },
];

const FALL = { feld: "versicherungStatus", werte: [...VERSICHERUNG_STATUS] };
export function versicherungFelder(vertraege: { id: string; name: string; anbieter: string | null }[]): FeldDefinition[] {
  return [
    { name: "versicherungStatus", beschriftung: "Stand", typ: "auswahl", optionen: optionen(VERSICHERUNG_STATUS, VERSICHERUNG_STATUS_TEXT), leer: "kein Versicherungsfall", breit: true },
    { name: "versicherungVertragId", beschriftung: "Vertrag", typ: "auswahl", optionen: vertraege.map((v) => ({ wert: v.id, text: [v.name, v.anbieter].filter(Boolean).join(" · ") })), leer: vertraege.length ? "keiner" : "keine Versicherung unter Verträge", nurWenn: FALL, breit: true },
    { name: "versicherungName", beschriftung: "Versicherung (ohne Vertrag)", nurWenn: FALL },
    { name: "schadennummer", beschriftung: "Schadennummer", nurWenn: FALL },
    { name: "versicherungGemeldetAm", beschriftung: "Der Versicherung gemeldet am", typ: "datum", nurWenn: FALL },
    { name: "erstattungErwartet", beschriftung: "Erwartete Erstattung", typ: "euro", nurWenn: FALL },
  ];
}

export const dokumentFelder: FeldDefinition[] = [
  { name: "rolle", beschriftung: "Art", typ: "auswahl", optionen: optionen(DOKUMENT_ROLLEN, DOKUMENT_ROLLE_TEXT) },
  { name: "titel", beschriftung: "Titel", hinweis: "leer = lesbarer Titel aus Art und Ort, z. B. „Rechnung – WE 12“" },
  { name: "datei", beschriftung: "Datei", typ: "datei", fotosAlsPdf: true, pflicht: true, breit: true },
];

/** Herkunft einer Einnahme; leer bleibt „keine Angabe“. */
export const EINNAHME_ROLLE_FELD: FeldDefinition = { name: "schadenRolle", beschriftung: "Bei Einnahmen: woher?", typ: "auswahl", breit: true, leer: "keine Angabe", optionen: optionen(EINNAHME_ROLLEN, EINNAHME_ROLLE_TEXT), hinweis: "Nur Erstattungen der Versicherung zählen im Versicherungsfall." };

export function buchungText(b: { art: string; kategorie: string; betragCent: number; datum: Date; beschreibung: string | null }): string {
  return `${formatiereDatum(b.datum)} · ${b.art === "AUSGABE" ? "−" : "+"}${euroText(b.betragCent)} · ${b.beschreibung || KATEGORIE_BEZEICHNUNG[b.kategorie as BuchungsKategorie]}`;
}

export const AUFTRAG_FELDER: FeldDefinition[] = [
  { name: "beschreibung", beschriftung: "Was ist zu tun?", typ: "textbereich", pflicht: true, breit: true, hinweis: "Geht so an den Handwerker. Bitte Namen und Persönliches des Mieters herausnehmen." },
  { name: "wunschtermin", beschriftung: "Gewünschter Termin", platzhalter: "z. B. in der Woche ab 11.01." },
  { name: "datum", beschriftung: "Datum des Schreibens", typ: "datum" },
  { name: "kostenArt", beschriftung: "Kosten", typ: "auswahl", optionen: optionen(KOSTEN_ARTEN, KOSTEN_ART_TEXT), breit: true, hinweis: "„Vor der Ausführung ein Angebot“ macht aus dem Auftrag eine Bitte um ein Angebot." },
  { name: "kostenrahmen", beschriftung: "Kostenrahmen (brutto)", typ: "euro", pflicht: true, nurWenn: { feld: "kostenArt", werte: ["RAHMEN"] } },
  { name: "rechnungAn", beschriftung: "Rechnungsanschrift", typ: "textbereich", breit: true },
  { name: "zusatz", beschriftung: "Zusatz", typ: "textbereich", breit: true },
];
/** Vorgabe aus: Name und Telefon des Mieters gehen nur mit ausdrücklichem Haken an den Handwerker. */
export const MIETER_NENNEN_FELD: FeldDefinition = {
  name: "mieterNennen",
  beschriftung: "Mieter als Ansprechpartner vor Ort nennen (Name und Telefon)",
  typ: "schalter",
  breit: true,
  hinweis: "Nur mit dem Mieter abgestimmt ankreuzen: Seine Daten gehen damit an den Handwerker.",
};

export const TERMIN_FELDER: FeldDefinition[] = [
  { name: "anlass", beschriftung: "Schaden in Worten", pflicht: true, breit: true },
  { name: "datum", beschriftung: "Datum des Schreibens", typ: "datum" },
  { name: "zusatz", beschriftung: "Zusatz", typ: "textbereich", breit: true },
];
