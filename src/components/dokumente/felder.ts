// Bezeichnungen und Formularfelder der Dokumente (Namen wie in src/server/dienste/dokument-schemata.ts).

import type { OrtsOption } from "@/lib/orts-optionen";
import type { FeldDefinition } from "@/components/formular/typen";
import type { AuswahlOption } from "@/components/ui/auswahl";
import type { AbzeichenTon } from "@/components/ui/abzeichen";
import { ABRECHNUNGS_ROLLEN, ROLLE_BEZEICHNUNG } from "@/lib/abrechnungs-rolle";
import { datumZuEingabe } from "@/lib/datum";
import { KATEGORIE_BEZEICHNUNG } from "@/lib/dokumente/kategorien";
import { vorgangFeld } from "@/components/vorgang/vorgang-feld-definition";

export { KATEGORIE_BEZEICHNUNG };

export const KATEGORIE_OPTIONEN: AuswahlOption[] = Object.entries(KATEGORIE_BEZEICHNUNG).map(([wert, text]) => ({
  wert,
  text,
}));

export const KI_STATUS: Record<string, { text: string; ton: AbzeichenTon }> = {
  KEINE: { text: "nicht ausgewertet", ton: "neutral" },
  LAEUFT: { text: "KI läuft", ton: "akzent" },
  FERTIG: { text: "KI fertig", ton: "erfolg" },
  FEHLER: { text: "KI-Fehler", ton: "fehler" },
};

const ROLLE_OPTIONEN: AuswahlOption[] = ABRECHNUNGS_ROLLEN.map((wert) => ({ wert, text: ROLLE_BEZEICHNUNG[wert] }));

/** Auswahl „Rolle in der Abrechnung“ (nur an Dokumenten einer Abrechnung). */
export const ROLLE_FELD: FeldDefinition = {
  name: "abrechnungsRolle",
  beschriftung: "Rolle in der Abrechnung",
  typ: "auswahl",
  optionen: ROLLE_OPTIONEN,
  leer: "– keine –",
  hinweis: "Bestimmt, was „Übernehmen“ aus dem KI-Vorschlag setzt",
};

export const TITEL_HINWEIS = "Leer lassen: Die App nimmt den Vorschlag, der nach der Wahl der Datei hier steht.";

export function dokumentFelder(standardKategorie = "SONSTIGES", mitRolle = false, titelVorschlag: FeldDefinition["titelVorschlag"] = {}): FeldDefinition[] {
  return [
    {
      name: "titel",
      beschriftung: "Titel",
      hinweis: TITEL_HINWEIS,
      breit: true,
      titelVorschlag,
    },
    {
      name: "kategorie",
      beschriftung: "Kategorie",
      typ: "auswahl",
      optionen: [
        ...KATEGORIE_OPTIONEN.filter((o) => o.wert === standardKategorie),
        ...KATEGORIE_OPTIONEN.filter((o) => o.wert !== standardKategorie),
      ],
      pflicht: true,
    },
    { name: "datum", beschriftung: "Datum", typ: "datum", hinweis: "Datum des Schreibens" },
    ...(mitRolle ? [{ ...ROLLE_FELD, breit: true }] : []),
    { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true },
  ];
}

/** Felder zum Bearbeiten; die Rolle nur, wenn das Dokument an einer Abrechnung hängt (fällt beim Umhängen weg). */
export function dokumentBearbeitenFelder(orte: OrtsOption[], mitRolle = false, geschuetzt = false): FeldDefinition[] {
  return [
    { name: "titel", beschriftung: "Titel", pflicht: true, breit: true },
    { name: "kategorie", beschriftung: "Kategorie", typ: "auswahl", optionen: KATEGORIE_OPTIONEN, pflicht: true },
    { name: "datum", beschriftung: "Datum", typ: "datum" },
    { name: "loeschenAb", beschriftung: "Löschen ab", typ: "datum", breit: true, hinweis: "Freiwillig. Ab diesem Tag erinnert die App ans Löschen; gelöscht wird nur durch Sie. Leer = ohne Löschdatum." },
    ...(geschuetzt ? [] : [{ name: "ort", beschriftung: "Gehört zu", typ: "ort", auswahlTitel: "Zuordnen zu …", optionen: orte, pflicht: true, breit: true } satisfies FeldDefinition, vorgangFeld("dokument")]),
    ...(mitRolle ? [{ ...ROLLE_FELD, hinweis: "Fällt weg, wenn das Dokument woandershin umgehängt wird", breit: true }] : []),
    { name: "notiz", beschriftung: "Notiz", typ: "textbereich", breit: true },
    ...(geschuetzt ? [] : [{
      name: "fuerMieter",
      beschriftung: "Für Mieter freigeben",
      typ: "schalter",
      breit: true,
      bereich: "mieterzugang",
      hinweis:
        "Nur am Mietverhältnis, an einer Nebenkostenabrechnung (sichtbar ab „Versendet“) und am Wohnobjekt (dort für alle Mieter des Objekts). Mieter sehen Titel und Datei, nie Notiz, Text oder KI-Ergebnis.",
    } satisfies FeldDefinition]),
  ];
}

export function dokumentWerte(d: {
  titel: string;
  kategorie: string;
  datum: Date | null;
  notiz: string | null;
  fuerMieter: boolean;
  abrechnungsRolle?: string | null;
  loeschenAb?: Date | null;
}, ort: string): Record<string, string> {
  return {
    titel: d.titel,
    kategorie: d.kategorie,
    datum: datumZuEingabe(d.datum),
    notiz: d.notiz ?? "",
    loeschenAb: datumZuEingabe(d.loeschenAb),
    ort,
    fuerMieter: d.fuerMieter ? "ja" : "nein",
    abrechnungsRolle: d.abrechnungsRolle ?? "",
  };
}

/** Dateigröße lesbar, z. B. „1,2 MB“. */
export function groesseText(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb).toLocaleString("de-DE")} KB`;
  return `${(kb / 1024).toLocaleString("de-DE", { maximumFractionDigits: 1 })} MB`;
}
