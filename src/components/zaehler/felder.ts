// Formularfelder und Vorbelegungen für Zähler und Zählerstände (Namen wie in src/server/dienste/zaehler-schemata.ts).

import type { FeldDefinition } from "@/components/formular/typen";
import type { AuswahlOption } from "@/components/ui/auswahl";
import { datumZuEingabe } from "@/lib/datum";
import {
  EINHEIT_VORGABE,
  ERFASSBARE_QUELLEN,
  QUELLE_BEZEICHNUNG,
  standZuEingabe,
  ZAEHLER_ART_BEZEICHNUNG,
  ZAEHLER_ARTEN,
} from "@/lib/zaehler";

export const ART_OPTIONEN: AuswahlOption[] = ZAEHLER_ARTEN.map((a) => ({
  wert: a,
  text: `${ZAEHLER_ART_BEZEICHNUNG[a]} (${EINHEIT_VORGABE[a]})`,
}));

const QUELLE_OPTIONEN: AuswahlOption[] = ERFASSBARE_QUELLEN.map((q) => ({ wert: q, text: QUELLE_BEZEICHNUNG[q] }));

export const ZAEHLER_FELDER: FeldDefinition[] = [
  { name: "art", beschriftung: "Art", typ: "auswahl", optionen: ART_OPTIONEN, pflicht: true },
  { name: "nummer", beschriftung: "Zählernummer", pflicht: true, platzhalter: "z. B. 1ESY1160123456" },
  { name: "einheit", beschriftung: "Einheit", hinweis: "Leer = Vorgabe der Art (kWh, m³, Einheiten)" },
  { name: "lage", beschriftung: "Lage", platzhalter: "z. B. Bad, Keller" },
  { name: "eingebautAm", beschriftung: "Eingebaut am", typ: "datum" },
  { name: "ausgebautAm", beschriftung: "Ausgebaut am", typ: "datum", hinweis: "Statt Löschen, wenn der Zähler Stände hat" },
  { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true },
];

export const STAND_FELDER: FeldDefinition[] = [
  { name: "datum", beschriftung: "Datum", typ: "datum", pflicht: true },
  { name: "stand", beschriftung: "Stand", typ: "zahl", pflicht: true, platzhalter: "z. B. 12345,6" },
  { name: "quelle", beschriftung: "Quelle", typ: "auswahl", optionen: QUELLE_OPTIONEN },
  {
    name: "notiz",
    beschriftung: "Notiz",
    typ: "textbereich",
    breit: true,
    hinweis: "Pflicht, wenn der Stand niedriger ist als der letzte frühere (Zählertausch, Überlauf)",
  },
];

/** Paket „kaution“: Foto der Ablesung beim Erfassen (am Handy mit der Kamera). */
export const FOTO_FELD_DEF: FeldDefinition = {
  name: "foto",
  beschriftung: "Foto der Ablesung",
  typ: "datei",
  accept: "image/jpeg,image/png,image/webp",
  breit: true,
  hinweis: "Optional; am Handy auch mit der Kamera. Liegt danach unter den Dokumenten dieses Orts.",
};

export const STAND_ERFASSEN_FELDER: FeldDefinition[] = [...STAND_FELDER, FOTO_FELD_DEF];

/** Bearbeiten: neues Foto ersetzt das bisherige; „Foto entfernen“ nur, wenn eins am Stand hängt. */
export function standBearbeitenFelder(mitFoto: boolean): FeldDefinition[] {
  return [
    ...STAND_FELDER,
    { ...FOTO_FELD_DEF, beschriftung: mitFoto ? "Neues Foto der Ablesung" : "Foto der Ablesung" },
    ...(mitFoto ? [{ name: "fotoEntfernen", beschriftung: "Foto vom Stand entfernen (das Dokument bleibt)", typ: "schalter" as const, breit: true }] : []),
  ];
}

export function zaehlerWerte(z: {
  art: string;
  nummer: string;
  einheit: string;
  lage: string | null;
  eingebautAm: Date | null;
  ausgebautAm: Date | null;
  notiz: string | null;
}): Record<string, string> {
  return {
    art: z.art,
    nummer: z.nummer,
    einheit: z.einheit,
    lage: z.lage ?? "",
    eingebautAm: datumZuEingabe(z.eingebautAm),
    ausgebautAm: datumZuEingabe(z.ausgebautAm),
    notiz: z.notiz ?? "",
  };
}

export function standWerte(s: { datum: Date; stand: { toString(): string }; quelle: string; notiz: string | null }): Record<string, string> {
  return { datum: datumZuEingabe(s.datum), stand: standZuEingabe(s.stand), quelle: s.quelle, notiz: s.notiz ?? "" };
}
