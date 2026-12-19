// Arten „zaehler“, „zaehlerstaende“ und „uebergabeprotokolle“ für REST und MCP. Zähler und Stände: lesen, anlegen,
// ändern (mit base_version), kein Löschen. Übergabeprotokolle nur lesend (ohne Bilddaten, mit Zählerständen);
// Aufnehmen, Unterschreiben und Abschließen gibt es nur in der Web-Oberfläche. Außen: Datum „JJJJ-MM-TT“, Stände als
// Text mit Punkt („12345.678“, Eingabe auch als Zahl).

import { z } from "zod";
import { datumZuEingabe } from "@/lib/datum";
import { ERFASSBARE_QUELLEN, ZAEHLER_ARTEN } from "@/lib/zaehler";
import { EingabeFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import { holeUebergabeprotokoll, listeUebergabeprotokolle } from "@/server/dienste/uebergabeprotokolle";
import { aendereZaehler, holeZaehler, legeZaehlerAn, listeZaehler } from "@/server/dienste/zaehler";
import { aendereZaehlerstand, holeZaehlerstand, legeZaehlerstandAn, listeZaehlerstaende } from "@/server/dienste/zaehlerstaende";
import type { Art, Filter } from "./arten";
import { ergaenze, pruefeEingabe, type Felder } from "./eingabe";

const MELDUNG_DATUM = "Bitte ein Datum als JJJJ-MM-TT angeben.";
const text = () => z.string({ error: "Bitte einen Text oder null angeben." }).nullable().optional();
const datum = () => z.string({ error: MELDUNG_DATUM }).regex(/^\d{4}-\d{2}-\d{2}$/, MELDUNG_DATUM).nullable().optional();

const ZAEHLER_FELDER: Felder = {
  art: z
    .enum(ZAEHLER_ARTEN, { error: `Bitte eine Art angeben: ${ZAEHLER_ARTEN.join(", ")}.` })
    .nullable()
    .optional(),
  nummer: text().describe("Zählernummer; je Ort und Art eindeutig."),
  einheit: text().describe("Leer = Vorgabe der Art (kWh, m³, Einheiten)."),
  lage: text().describe("z. B. Bad, Keller."),
  eingebautAm: datum(),
  ausgebautAm: datum().describe("Statt Löschen: Zähler mit Ständen bekommen ein Ausbaudatum."),
  notiz: text(),
};
const ZAEHLER_ANLEGEN_FELDER: Felder = {
  wohnungId: text().describe("Genau eines von wohnungId und wohnobjektId (Allgemeinzähler); danach fest."),
  wohnobjektId: text().describe("Genau eines von wohnungId und wohnobjektId (Allgemeinzähler); danach fest."),
  ...ZAEHLER_FELDER,
};

const STAND_FELDER: Felder = {
  datum: datum(),
  stand: z
    .union([z.string(), z.number()], { error: "Bitte den Stand als Zahl oder Text angeben, z. B. 12345.678." })
    .nullable()
    .optional()
    .describe("Höchstens drei Nachkommastellen."),
  quelle: z
    .enum(ERFASSBARE_QUELLEN, { error: `Bitte eine Quelle angeben: ${ERFASSBARE_QUELLEN.join(", ")}.` })
    .nullable()
    .optional()
    .describe("ABLESUNG, ABRECHNUNG oder MANUELL (Standard). UEBERGABE entsteht nur über ein Übergabeprotokoll."),
  notiz: text().describe("Pflicht, wenn der Stand kleiner ist als der letzte frühere (Zählertausch, Überlauf)."),
};
const STAND_ANLEGEN_FELDER: Felder = { zaehlerId: z.string({ error: "Bitte die Id des Zählers angeben." }), ...STAND_FELDER };

function verlangeBaseVersion(baseVersion: unknown) {
  if (baseVersion === undefined || baseVersion === null) {
    throw new EingabeFehler({ base_version: "Pflichtfeld: die zuletzt gelesene Version." });
  }
}

/** Außen → Dienst: Zahlen als Text (Stand mit Punkt), null bleibt null. */
function zuDienst(daten: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(daten)
      .filter(([, w]) => w !== undefined)
      .map(([k, w]) => [k, typeof w === "number" ? String(w) : w]),
  );
}

async function mitAussenNamen<T>(f: () => Promise<T>): Promise<T> {
  try {
    return await f();
  } catch (fehler) {
    if (fehler instanceof EingabeFehler && fehler.feldFehler.baseVersion) {
      const { baseVersion, ...rest } = fehler.feldFehler;
      throw new EingabeFehler({ ...rest, base_version: baseVersion }, fehler.message);
    }
    throw fehler;
  }
}

// ---------------------------------------------------------------------------
// Ausgabe
// ---------------------------------------------------------------------------

const tag = (d: Date | null) => (d ? datumZuEingabe(d) : null);
const kopf = (o: { id: string; version: number; erstelltAm: Date; geaendertAm: Date }) => ({
  id: o.id,
  version: o.version,
  erstelltAm: o.erstelltAm.toISOString(),
  geaendertAm: o.geaendertAm.toISOString(),
});

type StandRoh = {
  id: string;
  version: number;
  erstelltAm: Date;
  geaendertAm: Date;
  zaehlerId: string;
  datum: Date;
  stand: { toString(): string };
  quelle: string;
  notiz: string | null;
  uebergabeprotokollId: string | null;
  verbrauch?: string | null;
  niedriger?: boolean;
};

export function standAus(s: StandRoh) {
  return {
    ...kopf(s),
    zaehlerId: s.zaehlerId,
    datum: tag(s.datum),
    stand: s.stand.toString(),
    quelle: s.quelle,
    notiz: s.notiz,
    uebergabeprotokollId: s.uebergabeprotokollId,
    ...(s.verbrauch !== undefined ? { verbrauchSeitVorher: s.verbrauch, niedrigerAlsZuvor: s.niedriger ?? false } : {}),
  };
}

type ZaehlerRoh = Awaited<ReturnType<typeof legeZaehlerAn>> & { staende?: StandRoh[] };

export function zaehlerAus(z: ZaehlerRoh, mitStaenden = false) {
  const letzter = z.staende?.[0];
  return {
    ...kopf(z),
    wohnungId: z.wohnungId,
    wohnobjektId: z.wohnobjektId,
    art: z.art,
    nummer: z.nummer,
    einheit: z.einheit,
    lage: z.lage,
    eingebautAm: tag(z.eingebautAm),
    ausgebautAm: tag(z.ausgebautAm),
    notiz: z.notiz,
    letzterStand: letzter ? { datum: tag(letzter.datum), stand: letzter.stand.toString(), quelle: letzter.quelle } : null,
    ...(mitStaenden ? { staende: (z.staende ?? []).map(standAus) } : {}),
  };
}

type ProtokollRoh = Awaited<ReturnType<typeof holeUebergabeprotokoll>>;

/** Protokoll ohne Bilddaten: Fotos nur als Angaben, Unterschriften nur Name und „vorhanden“. */
export function protokollAus(p: ProtokollRoh) {
  return {
    ...kopf(p),
    mietverhaeltnisId: p.mietverhaeltnisId,
    art: p.art,
    status: p.status,
    datum: tag(p.datum),
    anwesende: p.anwesende,
    bemerkungen: p.bemerkungen,
    schluessel: p.schluessel,
    raeume: p.raeume,
    keineZaehler: p.keineZaehler,
    zaehlerangaben: p.zaehlerangaben,
    zaehlerstaende: p.staende.map((s) => ({ id: s.id, zaehlerId: s.zaehlerId, datum: tag(s.datum), stand: s.stand, notiz: s.notiz })),
    fotos: p.fotos.map((f) => ({
      id: f.id,
      raumIndex: f.raumIndex,
      beschriftung: f.beschriftung,
      dateiname: f.dateiname,
      mimeTyp: f.mimeTyp,
      groesse: f.groesse,
    })),
    unterschriftVermieter: { name: p.unterschriftVermieterName, vorhanden: !!p.unterschriftVermieterSha },
    unterschriftMieter: { name: p.unterschriftMieterName, vorhanden: !!p.unterschriftMieterSha },
    abgeschlossenAm: p.abgeschlossenAm?.toISOString() ?? null,
  };
}

// ---------------------------------------------------------------------------
// Arten
// ---------------------------------------------------------------------------

const MELDUNG_ZAEHLER_FILTER = "Bitte genau einen Filter angeben: wohnung oder wohnobjekt.";

function ortAusFilter(f: Filter) {
  const wohnung = f.wohnung as string | undefined;
  const wohnobjekt = f.wohnobjekt as string | undefined;
  if (wohnung && !wohnobjekt) return { art: "wohnung", id: wohnung } as const;
  if (wohnobjekt && !wohnung) return { art: "wohnobjekt", id: wohnobjekt } as const;
  throw new EingabeFehler({ wohnung: MELDUNG_ZAEHLER_FILTER }, MELDUNG_ZAEHLER_FILTER);
}

function pflichtFilter(f: Filter, name: string, meldung: string): string {
  const wert = f[name];
  if (typeof wert !== "string" || !wert) throw new EingabeFehler({ [name]: meldung }, meldung);
  return wert;
}

export const zaehler: Art = {
  name: "zaehler",
  einzahl: "zaehler",
  bezeichnung: "Zähler",
  filter: [
    { name: "wohnung", typ: "id", beschreibung: "Zähler dieser Wohnung (Id). Genau ein Filter ist nötig." },
    { name: "wohnobjekt", typ: "id", beschreibung: "Allgemeinzähler dieses Wohnobjekts (Id). Genau ein Filter ist nötig." },
  ],
  anlegenFelder: ZAEHLER_ANLEGEN_FELDER,
  aendernFelder: ZAEHLER_FELDER,
  liste: async (a, f) => (await listeZaehler(a, ortAusFilter(f))).map((z) => zaehlerAus(z)),
  hole: async (a, id) => zaehlerAus(await holeZaehler(a, id), true),
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    const daten = pruefeEingabe(ZAEHLER_ANLEGEN_FELDER, eingabe);
    const z = await mitAussenNamen(() => legeZaehlerAn(a, zuDienst(daten)));
    return zaehlerAus(await holeZaehler(a, z.id));
  },
  // Der Dienst ersetzt alle Felder; fehlende kommen aus dem gespeicherten Stand. Der Ort ist fest.
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    verlangeBaseVersion(baseVersion);
    const daten = pruefeEingabe(ZAEHLER_FELDER, eingabe);
    const alles = ergaenze(ZAEHLER_FELDER, zaehlerAus(await holeZaehler(a, id)), daten);
    await mitAussenNamen(() => aendereZaehler(a, id, baseVersion, zuDienst(alles)));
    return zaehlerAus(await holeZaehler(a, id));
  },
};

export const zaehlerstaende: Art = {
  name: "zaehlerstaende",
  einzahl: "zaehlerstand",
  bezeichnung: "Zählerstand",
  filter: [{ name: "zaehler", typ: "id", beschreibung: "Stände dieses Zählers (Id), neueste zuerst, mit Verbrauch. Pflicht." }],
  anlegenFelder: STAND_ANLEGEN_FELDER,
  aendernFelder: STAND_FELDER,
  liste: async (a, f) =>
    (await listeZaehlerstaende(a, pflichtFilter(f, "zaehler", "Bitte den Filter zaehler angeben (Id des Zählers)."))).map(standAus),
  hole: async (a, id) => standAus(await holeZaehlerstand(a, id)),
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    const { zaehlerId, ...daten } = pruefeEingabe(STAND_ANLEGEN_FELDER, eingabe);
    return standAus(await mitAussenNamen(() => legeZaehlerstandAn(a, zaehlerId as string, zuDienst(daten))));
  },
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    verlangeBaseVersion(baseVersion);
    const daten = pruefeEingabe(STAND_FELDER, eingabe);
    const alles = ergaenze(STAND_FELDER, standAus(await holeZaehlerstand(a, id)), daten);
    return standAus(await mitAussenNamen(() => aendereZaehlerstand(a, id, baseVersion, zuDienst(alles))));
  },
};

export const uebergabeprotokolle: Art = {
  name: "uebergabeprotokolle",
  einzahl: "uebergabeprotokoll",
  bezeichnung: "Übergabeprotokoll",
  filter: [{ name: "mietverhaeltnis", typ: "id", beschreibung: "Protokolle dieses Mietverhältnisses (Id). Pflicht." }],
  liste: async (a, f) =>
    (await listeUebergabeprotokolle(a, pflichtFilter(f, "mietverhaeltnis", "Bitte den Filter mietverhaeltnis angeben."))).map((p) => ({
      ...kopf(p),
      mietverhaeltnisId: p.mietverhaeltnisId,
      art: p.art,
      status: p.status,
      datum: tag(p.datum),
      abgeschlossenAm: p.abgeschlossenAm?.toISOString() ?? null,
      fotos: p._count.fotos,
      zaehlerstaende: p._count.staende,
    })),
  hole: async (a, id) => protokollAus(await holeUebergabeprotokoll(a, id)),
};

export const ZAEHLER_UEBERGABE_ARTEN: readonly Art[] = [zaehler, zaehlerstaende, uebergabeprotokolle];
