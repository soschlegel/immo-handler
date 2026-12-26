// Felder und Vorbelegung des Angebots einer Neuvermietung (Namen wie in src/server/dienste/neuvermietungen-schemata.ts).

import type { FeldDefinition } from "@/components/formular/typen";
import { datumZuEingabe } from "@/lib/datum";
import { centZuEingabe } from "@/lib/geld";
import { EINKOMMENS_FRAGE_TEXT, EINKOMMENS_FRAGEN, TIERE, TIERE_TEXT, type AngebotWerte, type Tiere } from "@/lib/neuvermietung/angebot";

/** Adresse des Formulars „Angebot ändern“ auf der Seite der Neuvermietung */
export const ANGEBOT_ADRESSE = "angebot";

/** Kurz: zum Beginnen */
export const ANGEBOT_FELDER: FeldDefinition[] = [
  { name: "kaltmiete", beschriftung: "Kaltmiete im Monat", typ: "euro" },
  { name: "kaution", beschriftung: "Kaution", typ: "euro" },
  { name: "kalteNebenkosten", beschriftung: "Kalte Nebenkosten im Monat", typ: "euro", hinweis: "Vorauszahlung ohne Heizung" },
  { name: "heizkosten", beschriftung: "Heizkosten im Monat", typ: "euro", hinweis: "Vorauszahlung mit zentralem Warmwasser; leer, wenn der Mieter direkt zahlt" },
  { name: "freiAb", beschriftung: "Frei ab", typ: "datum", hinweis: "leer = nach Vereinbarung" },
  { name: "tiere", beschriftung: "Haustiere", typ: "auswahl", leer: "– noch offen –", optionen: TIERE.map((t) => ({ wert: t, text: TIERE_TEXT[t] })), hinweis: "Bei „erlaubt“ fragt die Selbstauskunft nicht nach Tieren." },
];

/** Alles: zum Ändern */
export const ANGEBOT_ALLE_FELDER: FeldDefinition[] = [
  ...ANGEBOT_FELDER,
  { name: "haushaltsstrom", beschriftung: "Haushaltsstrom über die Nebenkosten", typ: "euro", breit: true, hinweis: "Nur, wenn der Strom der Wohnung über Sie läuft. Allgemeinstrom gehört zu den kalten Nebenkosten." },
  { name: "linkAnschrift", beschriftung: "Links: Anschrift der Einheit zeigen", typ: "schalter", breit: true, hinweis: "Gilt ab der Selbstauskunft. Vor der Besichtigung und im offenen Link entscheiden Sie das je Link." },
  { name: "linkZimmer", beschriftung: "Links: Zimmerzahl zeigen", typ: "schalter" },
  { name: "linkFlaeche", beschriftung: "Links: Wohnfläche zeigen", typ: "schalter" },
  { name: "einkommensFrage", beschriftung: "Wie wird nach dem Einkommen gefragt?", typ: "auswahl", breit: true, optionen: EINKOMMENS_FRAGEN.map((e) => ({ wert: e, text: EINKOMMENS_FRAGE_TEXT[e] })) },
  { name: "schwelle", beschriftung: "Betrag im Monat (netto)", typ: "euro", breit: true, nurWenn: { feld: "einkommensFrage", werte: ["SCHWELLE"] }, hinweis: "leer = Vorschlag: das Dreifache der Warmmiete" },
  { name: "notiz", beschriftung: "Interne Notiz", typ: "textbereich", breit: true, hinweis: "Bleibt stehen, wenn die Interessenten gelöscht sind. Bitte keine Namen." },
];

export function angebotWerte(
  a: AngebotWerte & { tiere: Tiere | null; linkAnschrift: boolean; linkZimmer: boolean; linkFlaeche: boolean; einkommensFrage: string; schwelleCent: number | null; notiz?: string | null },
): Record<string, string> {
  const jaNein = (w: boolean) => (w ? "ja" : "nein");
  return {
    kaltmiete: centZuEingabe(a.kaltmieteCent),
    kalteNebenkosten: centZuEingabe(a.kalteNebenkostenCent),
    heizkosten: centZuEingabe(a.heizkostenCent),
    haushaltsstrom: centZuEingabe(a.haushaltsstromCent),
    kaution: centZuEingabe(a.kautionCent),
    freiAb: datumZuEingabe(a.freiAb),
    tiere: a.tiere ?? "",
    linkAnschrift: jaNein(a.linkAnschrift),
    linkZimmer: jaNein(a.linkZimmer),
    linkFlaeche: jaNein(a.linkFlaeche),
    einkommensFrage: a.einkommensFrage,
    schwelle: centZuEingabe(a.schwelleCent),
    notiz: a.notiz ?? "",
  };
}
