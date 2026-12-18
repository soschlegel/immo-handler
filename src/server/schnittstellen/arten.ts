// Die Arten, die REST (/api/v1) und MCP anbieten. Jede Art ruft nur die vorhandenen Dienste; hier wird
// nur Eingabe und Ausgabe umgesetzt. Weitere Arten (Dokumente, Abrechnungen …) kommen als weiterer
// Eintrag in ARTEN dazu.

import { EingabeFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import {
  aendereHausverwaltung,
  holeHausverwaltung,
  legeHausverwaltungAn,
  listeHausverwaltungen,
} from "@/server/dienste/hausverwaltungen";
import {
  aendereMietverhaeltnis,
  holeMietverhaeltnis,
  legeMietverhaeltnisAn,
  listeMietverhaeltnisse,
} from "@/server/dienste/mietverhaeltnisse";
import { aendereWohnobjekt, holeWohnobjekt, legeWohnobjektAn, listeWohnobjekte } from "@/server/dienste/wohnobjekte";
import { aendereWohnung, holeWohnung, legeWohnungAn, listeWohnungen } from "@/server/dienste/wohnungen";
import {
  hausverwaltungAus,
  hausverwaltungDetailAus,
  mietverhaeltnisAus,
  wohnobjektAus,
  wohnobjektDetailAus,
  wohnungAus,
  wohnungDetailAus,
} from "./ausgabe";
import {
  ergaenze,
  feldnamenNachAussen,
  HAUSVERWALTUNG_FELDER,
  MIETVERHAELTNIS_ANLEGEN_FELDER,
  MIETVERHAELTNIS_FELDER,
  pruefeEingabe,
  WOHNOBJEKT_FELDER,
  WOHNUNG_ANLEGEN_FELDER,
  WOHNUNG_FELDER,
  zuDienstEingabe,
  type Felder,
} from "./eingabe";

export type Filter = Record<string, string | boolean>;

/** Beschreibung eines Listen-Filters: Name außen, Typ. */
export interface FilterDef {
  name: string;
  typ: "id" | "boolean";
  beschreibung: string;
}

export interface Art {
  /** Pfad unter /api/v1 und Mehrzahl in MCP-Werkzeugnamen, z. B. „wohnungen“. */
  name: string;
  /** Einzahl für MCP-Werkzeugnamen, z. B. „wohnung“. */
  einzahl: string;
  bezeichnung: string;
  filter: FilterDef[];
  /** Felder beim Anlegen bzw. Ändern (außen). */
  anlegenFelder: Felder;
  aendernFelder: Felder;
  liste(akteur: Akteur, filter: Filter): Promise<unknown[]>;
  hole(akteur: Akteur, id: string): Promise<unknown>;
  /** `eingabe` ist ungeprüftes JSON. */
  anlegen(akteur: Akteur, eingabe: unknown): Promise<unknown>;
  /** `eingabe` ist ungeprüftes JSON ohne `base_version`. */
  aendern(akteur: Akteur, id: string, baseVersion: unknown, eingabe: unknown): Promise<unknown>;
}

/** Ruft einen Dienst und setzt Feldnamen in dessen Eingabefehlern nach außen um. */
async function mitAussenNamen<T>(f: () => Promise<T>): Promise<T> {
  try {
    return await f();
  } catch (fehler) {
    throw feldnamenNachAussen(fehler);
  }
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
  filter: [],
  anlegenFelder: WOHNOBJEKT_FELDER,
  aendernFelder: WOHNOBJEKT_FELDER,
  liste: async (a) => (await listeWohnobjekte(a)).map((w) => wohnobjektAus(w)),
  hole: async (a, id) => wohnobjektDetailAus(await holeWohnobjekt(a, id)),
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
  bezeichnung: "Wohnung",
  filter: [{ name: "wohnobjekt", typ: "id", beschreibung: "Nur Wohnungen dieses Wohnobjekts (Id)." }],
  anlegenFelder: WOHNUNG_ANLEGEN_FELDER,
  aendernFelder: WOHNUNG_FELDER,
  liste: async (a, f) =>
    (await listeWohnungen(a, { wohnobjektId: f.wohnobjekt as string | undefined })).map((w) => wohnungAus(w)),
  hole: async (a, id) => wohnungDetailAus(await holeWohnung(a, id)),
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

/** Mieter aus der Ausgabe ohne Id, wie der Dienst sie beim Ersetzen erwartet. */
function mieterOhneId(m: unknown) {
  return Array.isArray(m) ? m.map(({ name, email, telefon }) => ({ name, email, telefon })) : m;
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
  // Der Dienst ersetzt alles samt Mieterliste; fehlende Felder kommen aus dem gespeicherten Stand.
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    verlangeBaseVersion(baseVersion);
    const daten = pruefeEingabe(MIETVERHAELTNIS_FELDER, eingabe);
    const gespeichert = mietverhaeltnisAus(await holeMietverhaeltnis(a, id));
    const alles = ergaenze(MIETVERHAELTNIS_FELDER, { ...gespeichert, mieter: mieterOhneId(gespeichert.mieter) }, daten);
    return mietverhaeltnisAus(
      await mitAussenNamen(() => aendereMietverhaeltnis(a, id, baseVersion, zuDienstEingabe(alles))),
    );
  },
};

export const ARTEN: readonly Art[] = [hausverwaltungen, wohnobjekte, wohnungen, mietverhaeltnisse];

export function findeArt(name: string): Art | undefined {
  return ARTEN.find((a) => a.name === name);
}
