// Die Arten, die REST (/api/v1) und MCP anbieten. Jede Art ruft nur die vorhandenen Dienste; hier wird
// nur Eingabe und Ausgabe umgesetzt. Weitere Arten (Dokumente, Abrechnungen …) kommen als weiterer
// Eintrag in ARTEN dazu.

import { leseStatusFilter } from "@/lib/objekt-status";
import { EingabeFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import {
  aendereHausverwaltung,
  holeHausverwaltung,
  legeHausverwaltungAn,
  listeHausverwaltungen,
} from "@/server/dienste/hausverwaltungen";
import { holeEigentumAmOrt } from "@/server/dienste/eigentum";
import { aendereKontakt, holeKontakt, legeKontaktAn, listeKontakte } from "@/server/dienste/kontakte";
import {
  aendereMietverhaeltnis,
  holeMietverhaeltnis,
  legeMietverhaeltnisAn,
  listeMietverhaeltnisse,
} from "@/server/dienste/mietverhaeltnisse";
import { aendereWohnobjekt, holeWohnobjekt, legeWohnobjektAn, listeWohnobjekte } from "@/server/dienste/wohnobjekte";
import { aendereWohnung, holeWohnung, legeWohnungAn, listeWohnungen } from "@/server/dienste/wohnungen";
import {
  aendereSelbstnutzung,
  holeSelbstnutzung,
  legeSelbstnutzungAn,
  listeSelbstnutzungen,
} from "@/server/dienste/selbstnutzungen";
import {
  hausverwaltungAus,
  hausverwaltungDetailAus,
  kontaktAus,
  mietverhaeltnisAus,
  selbstnutzungAus,
  wohnobjektAus,
  wohnobjektDetailAus,
  wohnungAus,
  wohnungDetailAus,
} from "./ausgabe";
import {
  ergaenze,
  feldnamenNachAussen,
  HAUSVERWALTUNG_FELDER,
  KONTAKT_ANLEGEN_FELDER,
  KONTAKT_FELDER,
  MIETVERHAELTNIS_ANLEGEN_FELDER,
  MIETVERHAELTNIS_FELDER,
  pruefeEingabe,
  SELBSTNUTZUNG_ANLEGEN_FELDER,
  SELBSTNUTZUNG_FELDER,
  WOHNOBJEKT_FELDER,
  WOHNUNG_ANLEGEN_FELDER,
  WOHNUNG_FELDER,
  zuDienstEingabe,
  type Felder,
} from "./eingabe";
import { abrechnungen } from "./abrechnungen";
import { AUFGABEN_ARTEN } from "./aufgaben";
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

/** Ruft einen Dienst und setzt Feldnamen in dessen Eingabefehlern nach außen um. */
async function mitAussenNamen<T>(f: () => Promise<T>): Promise<T> {
  try {
    return await f();
  } catch (fehler) {
    throw feldnamenNachAussen(fehler);
  }
}

/**
 * Wirksame Eigentümer mit Anteil (Paket „eigentuemer“) für get_wohnobjekt und get_wohnung; `herkunft`: eigene der
 * Einheit, vom Wohnobjekt geerbt oder keine (dann gilt der Betreiber der Installation).
 */
async function eigentumAus(a: Akteur, ort: { wohnobjektId: string } | { wohnungId: string }) {
  const e = await holeEigentumAmOrt(a, ort);
  return { herkunft: e.herkunft, anteile: e.wirksam.map((x) => ({ eigentuemerId: x.eigentuemerId, name: x.name, anteilProzent: x.basispunkte / 100 })) };
}

/** base_version muss beim Ändern dabei sein (Konflikterkennung). */
function verlangeBaseVersion(baseVersion: unknown) {
  if (baseVersion === undefined || baseVersion === null) {
    throw new EingabeFehler({ base_version: "Pflichtfeld: die zuletzt gelesene Version." });
  }
}

const hausverwaltungen: Art = {
  name: "hausverwaltungen",
  einzahl: "hausverwaltung",
  bezeichnung: "Hausverwaltung",
  filter: [],
  anlegenFelder: HAUSVERWALTUNG_FELDER,
  aendernFelder: HAUSVERWALTUNG_FELDER,
  liste: async (a) => (await listeHausverwaltungen(a)).map((h) => hausverwaltungAus(h)),
  hole: async (a, id) => hausverwaltungDetailAus(await holeHausverwaltung(a, id)),
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    const daten = pruefeEingabe(HAUSVERWALTUNG_FELDER, eingabe);
    return hausverwaltungAus(await mitAussenNamen(() => legeHausverwaltungAn(a, zuDienstEingabe(daten))));
  },
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    verlangeBaseVersion(baseVersion);
    const daten = pruefeEingabe(HAUSVERWALTUNG_FELDER, eingabe);
    const gespeichert = hausverwaltungAus(await holeHausverwaltung(a, id));
    const alles = ergaenze(HAUSVERWALTUNG_FELDER, gespeichert, daten);
    return hausverwaltungAus(
      await mitAussenNamen(() => aendereHausverwaltung(a, id, baseVersion, zuDienstEingabe(alles))),
    );
  },
};

const wohnobjekte: Art = {
  name: "wohnobjekte",
  einzahl: "wohnobjekt",
  bezeichnung: "Wohnobjekt",
  filter: [{ name: "status", typ: "text", beschreibung: "bestand (Vorgabe), kandidaten, verworfen oder alle." }],
  anlegenFelder: WOHNOBJEKT_FELDER,
  aendernFelder: WOHNOBJEKT_FELDER,
  liste: async (a, f) => (await listeWohnobjekte(a, leseStatusFilter(f.status))).map((w) => wohnobjektAus(w)),
  hole: async (a, id) => ({ ...wohnobjektDetailAus(await holeWohnobjekt(a, id)), eigentuemer: await eigentumAus(a, { wohnobjektId: id }) }),
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    const daten = pruefeEingabe(WOHNOBJEKT_FELDER, eingabe);
    return wohnobjektAus(await mitAussenNamen(() => legeWohnobjektAn(a, zuDienstEingabe(daten))));
  },
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    verlangeBaseVersion(baseVersion);
    const daten = pruefeEingabe(WOHNOBJEKT_FELDER, eingabe);
    const gespeichert = wohnobjektAus(await holeWohnobjekt(a, id));
    const alles = ergaenze(WOHNOBJEKT_FELDER, gespeichert, daten);
    return wohnobjektAus(await mitAussenNamen(() => aendereWohnobjekt(a, id, baseVersion, zuDienstEingabe(alles))));
  },
};

const wohnungen: Art = {
  name: "wohnungen",
  einzahl: "wohnung",
  bezeichnung: "Wohnung (Einheit: Wohnung, Haus oder Stellplatz)",
  filter: [{ name: "wohnobjekt", typ: "id", beschreibung: "Nur Wohnungen dieses Wohnobjekts (Id)." }],
  anlegenFelder: WOHNUNG_ANLEGEN_FELDER,
  aendernFelder: WOHNUNG_FELDER,
  liste: async (a, f) =>
    (await listeWohnungen(a, { wohnobjektId: f.wohnobjekt as string | undefined })).map((w) => wohnungAus(w)),
  hole: async (a, id) => ({ ...wohnungDetailAus(await holeWohnung(a, id)), eigentuemer: await eigentumAus(a, { wohnungId: id }) }),
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    const { wohnobjektId, ...daten } = pruefeEingabe(WOHNUNG_ANLEGEN_FELDER, eingabe);
    return wohnungAus(await mitAussenNamen(() => legeWohnungAn(a, wohnobjektId as string, zuDienstEingabe(daten))));
  },
  // Der Dienst ändert ohnehin nur übergebene Felder.
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    verlangeBaseVersion(baseVersion);
    const daten = pruefeEingabe(WOHNUNG_FELDER, eingabe);
    return wohnungAus(await mitAussenNamen(() => aendereWohnung(a, id, baseVersion, zuDienstEingabe(daten))));
  },
};

/** Mieter aus der Ausgabe mit Id: Der Dienst aktualisiert vorhandene Mieter anhand der Id. */
function mieterMitId(m: unknown) {
  return Array.isArray(m) ? m.map(({ id, name, email, telefon }) => ({ id, name, email, telefon })) : m;
}

const mietverhaeltnisse: Art = {
  name: "mietverhaeltnisse",
  einzahl: "mietverhaeltnis",
  bezeichnung: "Mietverhältnis",
  filter: [
    { name: "wohnung", typ: "id", beschreibung: "Nur Mietverhältnisse dieser Wohnung (Id)." },
    { name: "aktuell", typ: "boolean", beschreibung: "true: nur aktuelle, false: nur frühere und künftige." },
  ],
  anlegenFelder: MIETVERHAELTNIS_ANLEGEN_FELDER,
  aendernFelder: MIETVERHAELTNIS_FELDER,
  liste: async (a, f) =>
    (
      await listeMietverhaeltnisse(a, {
        wohnungId: f.wohnung as string | undefined,
        aktuell: f.aktuell as boolean | undefined,
      })
    ).map((m) => mietverhaeltnisAus(m)),
  hole: async (a, id) => mietverhaeltnisAus(await holeMietverhaeltnis(a, id)),
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    const { wohnungId, ...daten } = pruefeEingabe(MIETVERHAELTNIS_ANLEGEN_FELDER, eingabe);
    return mietverhaeltnisAus(
      await mitAussenNamen(() => legeMietverhaeltnisAn(a, wohnungId as string, zuDienstEingabe(daten))),
    );
  },
  // Fehlende Felder kommen aus dem gespeicherten Stand; Mieter mit Id bleiben erhalten, ohne Id kommen neu dazu.
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    verlangeBaseVersion(baseVersion);
    const daten = pruefeEingabe(MIETVERHAELTNIS_FELDER, eingabe);
    const gespeichert = mietverhaeltnisAus(await holeMietverhaeltnis(a, id));
    const alles = ergaenze(MIETVERHAELTNIS_FELDER, { ...gespeichert, mieter: mieterMitId(gespeichert.mieter) }, daten);
    return mietverhaeltnisAus(
      await mitAussenNamen(() => aendereMietverhaeltnis(a, id, baseVersion, zuDienstEingabe(alles))),
    );
  },
};

const selbstnutzungen: Art = {
  name: "selbstnutzungen",
  einzahl: "selbstnutzung",
  bezeichnung: "Selbstnutzung",
  filter: [{ name: "wohnung", typ: "id", beschreibung: "Nur Selbstnutzungen dieser Einheit (Id)." }],
  anlegenFelder: SELBSTNUTZUNG_ANLEGEN_FELDER,
  aendernFelder: SELBSTNUTZUNG_FELDER,
  liste: async (a, f) =>
    (await listeSelbstnutzungen(a, { wohnungId: f.wohnung as string | undefined })).map((s) => selbstnutzungAus(s)),
  hole: async (a, id) => selbstnutzungAus(await holeSelbstnutzung(a, id)),
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    const { wohnungId, ...daten } = pruefeEingabe(SELBSTNUTZUNG_ANLEGEN_FELDER, eingabe);
    return selbstnutzungAus(await mitAussenNamen(() => legeSelbstnutzungAn(a, wohnungId as string, zuDienstEingabe(daten))));
  },
  // Fehlende Felder kommen aus dem gespeicherten Stand; die Einheit ist fest.
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    verlangeBaseVersion(baseVersion);
    const daten = pruefeEingabe(SELBSTNUTZUNG_FELDER, eingabe);
    const gespeichert = selbstnutzungAus(await holeSelbstnutzung(a, id));
    const alles = ergaenze(SELBSTNUTZUNG_FELDER, gespeichert, daten);
    return selbstnutzungAus(await mitAussenNamen(() => aendereSelbstnutzung(a, id, baseVersion, zuDienstEingabe(alles))));
  },
  hinweisSchreiben: "Zeitraum darf sich nicht mit Mietverhältnissen oder anderen Selbstnutzungen der Einheit überschneiden. Löschen nur in der Web-Oberfläche.",
};

const MELDUNG_KONTAKT_FILTER = "Bitte genau einen Filter angeben: wohnobjekt oder mietverhaeltnis.";

/** Kontakte gibt es nur je Ort: genau einer der beiden Filter ist nötig. */
function kontaktOrtAusFilter(f: Filter) {
  const wohnobjekt = f.wohnobjekt as string | undefined;
  const mietverhaeltnis = f.mietverhaeltnis as string | undefined;
  if (wohnobjekt && !mietverhaeltnis) return { art: "wohnobjekt", id: wohnobjekt } as const;
  if (mietverhaeltnis && !wohnobjekt) return { art: "mietverhaeltnis", id: mietverhaeltnis } as const;
  throw new EingabeFehler({ wohnobjekt: MELDUNG_KONTAKT_FILTER }, MELDUNG_KONTAKT_FILTER);
}

const kontakte: Art = {
  name: "kontakte",
  einzahl: "kontakt",
  bezeichnung: "Kontakt",
  filter: [
    { name: "wohnobjekt", typ: "id", beschreibung: "Kontakte dieses Wohnobjekts (Id). Genau ein Filter ist nötig." },
    { name: "mietverhaeltnis", typ: "id", beschreibung: "Kontakte dieses Mietverhältnisses (Id). Genau ein Filter ist nötig." },
  ],
  anlegenFelder: KONTAKT_ANLEGEN_FELDER,
  aendernFelder: KONTAKT_FELDER,
  liste: async (a, f) => (await listeKontakte(a, kontaktOrtAusFilter(f))).map((k) => kontaktAus(k)),
  hole: async (a, id) => kontaktAus(await holeKontakt(a, id)),
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    const daten = pruefeEingabe(KONTAKT_ANLEGEN_FELDER, eingabe);
    return kontaktAus(await mitAussenNamen(() => legeKontaktAn(a, zuDienstEingabe(daten))));
  },
  // Der Dienst ersetzt alle Felder; fehlende kommen aus dem gespeicherten Stand. Der Ort ist fest.
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    verlangeBaseVersion(baseVersion);
    const daten = pruefeEingabe(KONTAKT_FELDER, eingabe);
    const gespeichert = kontaktAus(await holeKontakt(a, id));
    const alles = ergaenze(KONTAKT_FELDER, gespeichert, daten);
    return kontaktAus(await mitAussenNamen(() => aendereKontakt(a, id, baseVersion, zuDienstEingabe(alles))));
  },
};

export const ARTEN: readonly Art[] = [
  hausverwaltungen,
  wohnobjekte,
  wohnungen,
  mietverhaeltnisse,
  selbstnutzungen,
  kontakte,
  emails,
  ...FINANZ_ARTEN,
  ...AUFGABEN_ARTEN,
  dokumente,
  abrechnungen,
  ...ZAEHLER_UEBERGABE_ARTEN,
  eingang,
  exposes,
  energieausweise,
  belege,
  eigentuemer,
  szenarien,
  exposevorschlaege,
  sanierungen,
  unterlagenlisten,
  besichtigungen,
  unterlagenhinweise,
  sanierungsvorschlaege,
];

/** Alle Filter einer Art, bei blätternden Arten mit offset und anzahl. */
export function filterDefs(art: Art): FilterDef[] {
  return art.blaettern ? [...art.filter, ...SEITEN_FILTER] : art.filter;
}

export function findeArt(name: string): Art | undefined {
  return ARTEN.find((a) => a.name === name);
}
