// Formularfelder der Mieterhöhung (Paket „mieterhoehung“; Namen wie in den Schemata der Dienste).

import { VERSAND_FELDER } from "@/components/kaution/felder";
import type { FeldDefinition } from "@/components/formular/typen";
import { MIETANPASSUNG_ARTEN, MIETANPASSUNG_TEXT } from "@/lib/mieterhoehung/arten";

const NUR_INDEX = { feld: "art", werte: ["INDEXMIETE"] };

export const ANPASSUNG_ART_FELDER: FeldDefinition[] = [
  { name: "art", beschriftung: "Wie ändert sich die Miete?", typ: "auswahl", optionen: MIETANPASSUNG_ARTEN.map((a) => ({ wert: a, text: MIETANPASSUNG_TEXT[a] })), pflicht: true, breit: true, hinweis: "Wie im Mietvertrag vereinbart; ohne Vereinbarung gilt die Vergleichsmiete." },
  { name: "indexMonat", beschriftung: "Monat des Indexstands", platzhalter: "z. B. 05.2026", nurWenn: NUR_INDEX, hinweis: "Stand, auf dem die heutige Miete beruht." },
  { name: "indexWert", beschriftung: "Verbraucherpreisindex", platzhalter: "z. B. 124,8", nurWenn: NUR_INDEX },
  { name: "indexBasisjahr", beschriftung: "Basisjahr (= 100)", typ: "zahl", platzhalter: "z. B. 2020", nurWenn: NUR_INDEX, hinweis: "Steht beim Statistischen Bundesamt über der Reihe." },
];

export const ERHOEHUNG_VERSAND_FELDER: FeldDefinition[] = [
  ...VERSAND_FELDER,
  { name: "zugangAm", beschriftung: "Zugegangen am (wenn bekannt)", typ: "datum", breit: true, hinweis: "Fristen und Beginn der neuen Miete richten sich nach dem tatsächlichen Zugang; leer = Annahme aus dem Schreiben." },
];

export const UEBERNAHME_FELDER = (verlangen: boolean): FeldDefinition[] => [
  ...(verlangen ? [{ name: "zustimmungAm", beschriftung: "Zustimmung erhalten am", typ: "datum" as const, pflicht: true, breit: true }] : []),
  { name: "gueltigAb", beschriftung: "Neue Miete gilt ab", typ: "datum", pflicht: true },
  { name: "kaltmiete", beschriftung: "Neue Kaltmiete im Monat", typ: "euro", pflicht: true },
  { name: "stufeAnlegen", beschriftung: "Mietstufe jetzt anlegen", typ: "schalter", breit: true, hinweis: "Die Vorauszahlung bleibt wie bisher. Abwählen, wenn die Stufe schon eingetragen ist." },
];

export const ERGEBNIS_FELDER: FeldDefinition[] = [{ name: "datum", beschriftung: "Datum", typ: "datum", pflicht: true }];

export const DAEMPFUNG_FELDER: FeldDefinition[] = [
  { name: "daempfungAb", beschriftung: "Dämpfung der Indexmiete gilt ab", typ: "datum", breit: true, hinweis: "Tag nach der Verkündung des Gesetzes; leer = gilt nicht." },
];
