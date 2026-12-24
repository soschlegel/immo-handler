// Felder und Auswahllisten der Nebenkostenabrechnung (Paket „nebenkosten“). Keine Client-Komponente: von Server- und
// Client-Komponenten nutzbar.

import type { FeldDefinition } from "@/components/formular/typen";
import { AUFTEILUNG_TEXT, AUFTEILUNGEN, KOSTENARTEN } from "@/lib/nebenkosten/kostenarten";
import { MENGEN_EINHEITEN, SCHLUESSEL_TEXT, UMLAGESCHLUESSEL, type Umlageschluessel } from "@/lib/nebenkosten/schluessel";
import { ZAEHLER_ART_BEZEICHNUNG, ZAEHLER_ARTEN } from "@/lib/zaehler";

export const KOSTENART_OPTIONEN = KOSTENARTEN.map((k) => ({ wert: String(k.nr), text: `${k.nr} ${k.kurz}` }));

const schluesselOptionen = (liste: readonly Umlageschluessel[]) => liste.map((s) => ({ wert: s, text: SCHLUESSEL_TEXT[s] }));

export const SCHLUESSEL_OPTIONEN_EINHEIT = schluesselOptionen(UMLAGESCHLUESSEL);
export const SCHLUESSEL_OPTIONEN_HAUS = schluesselOptionen(UMLAGESCHLUESSEL.filter((s) => s !== "HAUSVERWALTUNG" && s !== "ANTEIL"));
export const AUFTEILUNG_OPTIONEN = AUFTEILUNGEN.map((a) => ({ wert: a, text: AUFTEILUNG_TEXT[a] }));

/** Posten mit Angaben in der Abrechnung eines Mieters. */
export const NEBENKOSTEN_POSTEN_FELDER: FeldDefinition[] = [
  { name: "bezeichnung", beschriftung: "Bezeichnung", pflicht: true, breit: true, hinweis: "Bei Kostenart 17 die Kosten genau benennen, z. B. „Dachrinnenreinigung“." },
  { name: "kostenart", beschriftung: "Kostenart (§ 2 BetrKV)", typ: "auswahl", optionen: KOSTENART_OPTIONEN, pflicht: true },
  { name: "umlageschluessel", beschriftung: "Schlüssel", typ: "auswahl", optionen: SCHLUESSEL_OPTIONEN_EINHEIT, pflicht: true },
  { name: "gesamtbetrag", beschriftung: "Gesamtbetrag", typ: "euro", pflicht: true, hinweis: "Kosten der Abrechnungseinheit (Haus bzw. laut Hausverwaltung) im Zeitraum." },
  { name: "anteilZaehler", beschriftung: "Anteil der Einheit: Zähler", typ: "zahl", hinweis: "z. B. 65,4 (m²); leer = ganz" },
  { name: "anteilNenner", beschriftung: "Anteil: Nenner", typ: "zahl", hinweis: "z. B. 245 (m² des Hauses)" },
  {
    name: "mengenEinheit",
    beschriftung: "Einheit der Mengen",
    typ: "auswahl",
    optionen: MENGEN_EINHEITEN.map((e) => ({ wert: e, text: e })),
    leer: "keine",
    hinweis: "z. B. m³ oder kWh; steht im Schreiben hinter dem Verbrauch.",
    nurWenn: { feld: "umlageschluessel", werte: ["VERBRAUCH", "HAUSVERWALTUNG"] },
  },
  {
    name: "aufteilung",
    beschriftung: "Aufteilung bei Mieterwechsel",
    typ: "auswahl",
    optionen: AUFTEILUNG_OPTIONEN,
    leer: "Vorgabe der Kostenart",
    hinweis: "Vorgabe: Wasser, Warmwasser, Heizung und Wohnungsstrom nach Zählerständen (ersatzweise Gradtage bzw. Tage), alles andere nach Tagen.",
  },
];

/** Die Felder mit der gespeicherten Einheit als Auswahl, auch wenn sie nicht zu den üblichen gehört. */
export function postenFelder(mengenEinheit: string | null): FeldDefinition[] {
  if (!mengenEinheit || (MENGEN_EINHEITEN as readonly string[]).includes(mengenEinheit)) return NEBENKOSTEN_POSTEN_FELDER;
  return NEBENKOSTEN_POSTEN_FELDER.map((f) => (f.name === "mengenEinheit" ? { ...f, optionen: [...(f.optionen ?? []), { wert: mengenEinheit, text: mengenEinheit }] } : f));
}

/** Posten der Hauskosten; Beträge je Einheit und beteiligte Einheiten kommen je Einheit dazu. */
export function hauspostenFelder(einheiten: { id: string; bezeichnung: string }[]): FeldDefinition[] {
  return [
    { name: "bezeichnung", beschriftung: "Bezeichnung", pflicht: true, breit: true },
    { name: "kostenart", beschriftung: "Kostenart (§ 2 BetrKV)", typ: "auswahl", optionen: KOSTENART_OPTIONEN, pflicht: true },
    {
      name: "umlageschluessel",
      beschriftung: "Schlüssel",
      typ: "auswahl",
      optionen: SCHLUESSEL_OPTIONEN_HAUS,
      pflicht: true,
      hinweis: "Heizung und Warmwasser (4–6) nur „direkt zugeordnet“ mit den Beträgen des Messdienstes je Einheit.",
    },
    { name: "betrag", beschriftung: "Betrag des ganzen Hauses", typ: "euro", pflicht: true },
    {
      name: "zaehlerArt",
      beschriftung: "Zählerart",
      typ: "auswahl",
      optionen: ZAEHLER_ARTEN.map((z) => ({ wert: z, text: ZAEHLER_ART_BEZEICHNUNG[z] })),
      leer: "Vorgabe der Kostenart",
      nurWenn: { feld: "umlageschluessel", werte: ["VERBRAUCH"] },
    },
    ...einheiten.map(
      (e): FeldDefinition => ({
        name: `einzel_${e.id}`,
        beschriftung: `Betrag ${e.bezeichnung}`,
        typ: "euro",
        nurWenn: { feld: "umlageschluessel", werte: ["DIREKT"] },
      }),
    ),
    ...einheiten.map(
      (e): FeldDefinition => ({
        name: `einheit_${e.id}`,
        beschriftung: `beteiligt: ${e.bezeichnung}`,
        typ: "schalter",
        hinweis: "Keine Einheit angekreuzt = alle Wohnungen und Häuser (ohne Stellplätze).",
      }),
    ),
  ];
}
