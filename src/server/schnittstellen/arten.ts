// Die Arten, die REST (/api/v1) und MCP anbieten. Jede Art ruft nur die vorhandenen Dienste; hier wird
// nur Eingabe und Ausgabe umgesetzt. Weitere Arten (Dokumente, Abrechnungen …) kommen als weiterer
// Eintrag in ARTEN dazu.

import type { Akteur } from "@/server/access/regeln";
import type { Felder } from "./eingabe";
import { hausverwaltungen, kontakte, mietverhaeltnisse, selbstnutzungen, wohnobjekte, wohnungen } from "./stammdaten";
import { abrechnungen } from "./abrechnungen";
import { hauskosten } from "./hauskosten";
import { AUFGABEN_ARTEN } from "./aufgaben";
import { auswertungen } from "./auswertungen";
import { belege } from "./belege";
import { eigentuemer } from "./eigentuemer";
import { dokumente } from "./dokumente";
import { eingang } from "./eingang";
import { emails } from "./emails";
import { energieausweise, exposes } from "./expose";
import { exposevorschlaege } from "./exposevorschlaege";
import { besichtigungen, sanierungen, sanierungsvorschlaege, unterlagenhinweise, unterlagenlisten } from "./sanierung";
import { FINANZ_ARTEN } from "./finanzen";
import { SEITEN_FILTER } from "./seiten";
import { szenarien } from "./szenarien";
import { ZAEHLER_UEBERGABE_ARTEN } from "./zaehler";
import { mietkonten, mietstufen } from "./mietkonto";
import { erinnerungen } from "./erinnerungen";
import { einrichtung } from "./einrichtung";
import { kontoimporte, kontoumsaetze, kontozuordnungen } from "./kontoabgleich";
import { kautionen, kautionsbewegungen, mahnschreiben } from "./kaution";
import { mieterhoehungen } from "./mieterhoehung";
import { vertragsdokumente } from "./vertragsdokumente";
import { kuendigungen } from "./kuendigung";
import { schaeden } from "./schaeden";
import { interessenten } from "./interessenten";
import { einladungslinks } from "./einladungslinks";
import { neuvermietungen } from "./neuvermietungen";
import { adressbuch } from "./adressbuch";
import { wissensartikel, wissensnotizen } from "./wissen";

export type Filter = Record<string, string | boolean | number>;

/** Beschreibung eines Listen-Filters: Name außen, Typ. */
export interface FilterDef {
  name: string;
  typ: "id" | "boolean" | "text" | "zahl";
  beschreibung: string;
}

/** Unterpfad /api/v1/{art}/{id}/{name} (nur REST), z. B. Datei eines Dokuments. Antwortet selbst. */
export interface Unterpfad {
  GET?(akteur: Akteur, id: string, request: Request): Promise<Response>;
  POST?(akteur: Akteur, id: string, request: Request): Promise<Response>;
}

export interface Art {
  /** Pfad unter /api/v1 und Mehrzahl in MCP-Werkzeugnamen, z. B. „wohnungen“. */
  name: string;
  /** Einzahl für MCP-Werkzeugnamen, z. B. „wohnung“. */
  einzahl: string;
  bezeichnung: string;
  /** Auch Lesen erst mit Schreibrecht (z. B. Eingang); MCP zeigt die Werkzeuge sonst nicht. */
  nurSchreiben?: boolean;
  filter: FilterDef[];
  /**
   * Liste blättert mit offset/anzahl (seiten.ts): Die Filter offset und anzahl kommen automatisch dazu, `liste`
   * liefert eine Seite { eintraege, gesamt, offset, anzahl, weiter, hinweis }.
   */
  blaettern?: boolean;
  /** Felder beim Anlegen bzw. Ändern (außen). Fehlen sie, ist die Art nur lesbar (z. B. E-Mails). */
  anlegenFelder?: Felder;
  aendernFelder?: Felder;
  /** Eine Liste; blätternde Arten und Buchungen, Aufgaben, Verträge liefern ein Objekt mit Seite (und Summen). */
  liste(akteur: Akteur, filter: Filter): Promise<unknown>;
  /** Optionen beim Einzelabruf (REST als Abfrageparameter, MCP als Argumente), z. B. Text eines Dokuments. */
  /** Zusatz zur Beschreibung des Werkzeugs `get_…`, ein Satz */
  holeBeschreibung?: string;
  holeOptionen?: FilterDef[];
  hole(akteur: Akteur, id: string, optionen?: Filter): Promise<unknown>;
  /** `eingabe` ist ungeprüftes JSON. */
  anlegen?(akteur: Akteur, eingabe: unknown): Promise<unknown>;
  /** Anlegen aus der rohen Anfrage (nur REST, z. B. Upload als multipart/form-data); MCP bietet es nicht an. */
  anlegenAusAnfrage?(akteur: Akteur, request: Request): Promise<unknown>;
  /** `eingabe` ist ungeprüftes JSON ohne `base_version`. */
  aendern?(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown): Promise<unknown>;
  /** Unterpfade je Objekt (nur REST). */
  unterpfade?: Record<string, Unterpfad>;
  /** base_version darf 0 sein (Eintrag ohne gespeicherte Angabe, z. B. Bauteil oder Punkt einer Liste); sonst ab 1. */
  baseVersionAbNull?: boolean;
  /** Zusatz zur Beschreibung der MCP-Werkzeuge create_… bzw. update_… (z. B. was nur die Web-Oberfläche kann). */
  hinweisSchreiben?: string;
}

export const ARTEN: readonly Art[] = [
  hausverwaltungen,
  wohnobjekte,
  wohnungen,
  mietverhaeltnisse,
  mietstufen,
  mietkonten,
  selbstnutzungen,
  kontakte,
  emails,
  ...FINANZ_ARTEN,
  ...AUFGABEN_ARTEN,
  dokumente,
  abrechnungen,
  hauskosten,
  ...ZAEHLER_UEBERGABE_ARTEN,
  eingang,
  exposes,
  energieausweise,
  belege,
  auswertungen,
  eigentuemer,
  szenarien,
  exposevorschlaege,
  sanierungen,
  unterlagenlisten,
  besichtigungen,
  unterlagenhinweise,
  sanierungsvorschlaege,
  erinnerungen,
  einrichtung,
  kontoimporte,
  kontoumsaetze,
  kontozuordnungen,
  kautionen,
  kautionsbewegungen,
  mahnschreiben,
  mieterhoehungen,
  vertragsdokumente,
  kuendigungen,
  schaeden,
  interessenten,
  einladungslinks,
  neuvermietungen,
  adressbuch,
  wissensartikel,
  wissensnotizen,
];

/** Alle Filter einer Art, bei blätternden Arten mit offset und anzahl. */
export function filterDefs(art: Art): FilterDef[] {
  return art.blaettern ? [...art.filter, ...SEITEN_FILTER] : art.filter;
}

export function findeArt(name: string): Art | undefined {
  return ARTEN.find((a) => a.name === name);
}
