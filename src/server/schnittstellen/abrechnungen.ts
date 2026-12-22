// Art „abrechnungen“ für REST und MCP: lesen (mit Posten, CO2-Feldern und Dokument-Verweisen), anlegen, ändern
// (Posten per Id abgleichen wie im Dienst), Status über PATCH. Nur REST: KI-Vorschläge lesen. Übernehmen eines
// KI-Vorschlags bleibt der Web-Oberfläche vorbehalten (Bestätigung durch einen Menschen). Kein Löschen.

import { z } from "zod";
import { datumZuEingabe } from "@/lib/datum";
import { EingabeFehler, KonfliktFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import { pruefeVersion } from "@/server/dienste/gemeinsam";
import { kiVorschlaegeFuerAbrechnung } from "@/server/dienste/abrechnung-ki";
import {
  aendereAbrechnung,
  holeAbrechnung,
  legeAbrechnungAn,
  listeAbrechnungen,
  setzeAbrechnungsStatus,
} from "@/server/dienste/abrechnungen";
import { ABRECHNUNGS_ARTEN, ABRECHNUNGS_STATUS } from "@/server/dienste/dokument-schemata";
import type { Art, Filter } from "./arten";
import { centZuText, ergaenze, pruefeEingabe, type Felder } from "./eingabe";
import { jsonAntwort } from "./json-antwort";
import { seiteAusDienst } from "./seiten";

// ---------------------------------------------------------------------------
// Ausgabe
// ---------------------------------------------------------------------------

const tag = (d: Date | null) => (d ? datumZuEingabe(d) : null);
const zahl = (d: { toString(): string } | null) => (d === null ? null : Number(d.toString()));

interface AbrechnungRoh {
  id: string;
  version: number;
  erstelltAm: Date;
  geaendertAm: Date;
  art: string;
  jahr: number;
  zeitraumVon: Date;
  zeitraumBis: Date;
  wohnungId: string;
  mietverhaeltnisId: string | null;
  grundlageId: string | null;
  status: string;
  gesamtCent: number | null;
  umlagefaehigCent: number | null;
  nichtUmlagefaehigCent: number | null;
  vorauszahlungenCent: number | null;
  ergebnisCent: number | null;
  messdienst: string | null;
  co2KostenCent: number | null;
  co2AnteilVermieterProzent: { toString(): string } | null;
  co2AnteilVermieterCent: number | null;
  notiz: string | null;
}

export function abrechnungAus(a: AbrechnungRoh) {
  return {
    id: a.id,
    version: a.version,
    erstelltAm: a.erstelltAm.toISOString(),
    geaendertAm: a.geaendertAm.toISOString(),
    art: a.art,
    jahr: a.jahr,
    zeitraumVon: tag(a.zeitraumVon),
    zeitraumBis: tag(a.zeitraumBis),
    wohnungId: a.wohnungId,
    mietverhaeltnisId: a.mietverhaeltnisId,
    grundlageId: a.grundlageId,
    status: a.status,
    gesamtCent: a.gesamtCent,
    umlagefaehigCent: a.umlagefaehigCent,
    nichtUmlagefaehigCent: a.nichtUmlagefaehigCent,
    vorauszahlungenCent: a.vorauszahlungenCent,
    ergebnisCent: a.ergebnisCent,
    messdienst: a.messdienst,
    co2KostenCent: a.co2KostenCent,
    co2AnteilVermieterProzent: zahl(a.co2AnteilVermieterProzent),
    co2AnteilVermieterCent: a.co2AnteilVermieterCent,
    notiz: a.notiz,
  };
}

type ListeRoh = Awaited<ReturnType<typeof listeAbrechnungen>>[number];
type DetailRoh = Awaited<ReturnType<typeof holeAbrechnung>>;

export function abrechnungListeAus(a: ListeRoh) {
  return {
    ...abrechnungAus(a),
    wohnung: { id: a.wohnung.id, bezeichnung: a.wohnung.bezeichnung, wohnobjekt: a.wohnung.wohnobjekt },
    mieter: a.mietverhaeltnis?.mieter.map((m) => m.name) ?? [],
    anzahlPosten: a._count.posten,
    anzahlDokumente: a._count.dokumente,
  };
}

export function abrechnungDetailAus(a: DetailRoh) {
  return {
    ...abrechnungAus(a),
    wohnung: { id: a.wohnung.id, bezeichnung: a.wohnung.bezeichnung, wohnobjekt: a.wohnung.wohnobjekt },
    mieter: a.mietverhaeltnis?.mieter.map((m) => m.name) ?? [],
    abgeleitete: a.abgeleitete.map((x) => ({ id: x.id, art: x.art, jahr: x.jahr })),
    posten: a.posten.map((p) => ({
      id: p.id,
      bezeichnung: p.bezeichnung,
      betragCent: p.betragCent,
      umlagefaehig: p.umlagefaehig,
      schluessel: p.schluessel,
      dokumentId: p.dokumentId,
      steuerermaessigung: p.steuerermaessigung ?? null,
      lohnanteilCent: p.lohnanteilCent ?? null,
    })),
    dokumente: a.dokumente.map((d) => ({
      id: d.id,
      titel: d.titel,
      abrechnungsRolle: d.abrechnungsRolle,
      kiStatus: d.kiStatus,
      kiZusammenfassung: d.kiZusammenfassung,
    })),
  };
}

/** Datumswerte in „JJJJ-MM-TT“ (KI-Vorschläge enthalten Zeiträume als Date). */
function ohneDate(wert: unknown): unknown {
  if (wert instanceof Date) return datumZuEingabe(wert);
  if (Array.isArray(wert)) return wert.map(ohneDate);
  if (wert && typeof wert === "object") return Object.fromEntries(Object.entries(wert).map(([k, v]) => [k, ohneDate(v)]));
  return wert;
}

type Vorschlag = Awaited<ReturnType<typeof kiVorschlaegeFuerAbrechnung>>[number];

export function kiVorschlagAus(v: Vorschlag) {
  return ohneDate({
    dokumentId: v.dokumentId,
    titel: v.titel,
    zusammenfassung: v.zusammenfassung,
    rolle: v.rolle,
    erkannteRolle: v.erkannteRolle,
    vorschlag: v.vorschlag,
    uebernahme: {
      art: v.plan.art,
      bereitsUebernommen: v.plan.bereitsUebernommen,
      aenderungen: v.plan.aenderungen,
      postenNeu: v.plan.neu,
      postenErsetzt: v.plan.entfernt.map((p) => p.id),
      rueckfrage: v.plan.rueckfrage,
      co2Fehler: v.plan.co2Fehler,
    },
  });
}

// ---------------------------------------------------------------------------
// Eingabe
// ---------------------------------------------------------------------------

const text = () => z.string({ error: "Bitte einen Text oder null angeben." }).nullable().optional();
const MELDUNG_CENT = "Bitte einen Betrag in Cent als ganze Zahl angeben, z. B. 85000 für 850,00 € (negativ = Guthaben).";
const centMitVorzeichen = () => z.number({ error: MELDUNG_CENT }).int(MELDUNG_CENT).nullable().optional();
const centPositiv = () =>
  z.number({ error: "Bitte einen Betrag in Cent als ganze Zahl ≥ 0 angeben." }).int().min(0, "Bitte einen Betrag ≥ 0 angeben.").nullable().optional();
const datum = () =>
  z.string({ error: "Bitte ein Datum als JJJJ-MM-TT angeben." }).regex(/^\d{4}-\d{2}-\d{2}$/, "Bitte ein Datum als JJJJ-MM-TT angeben.").nullable().optional();

const posten = z.strictObject({
  id: text().describe("Id eines vorhandenen Postens (bleibt erhalten); ohne Id = neuer Posten."),
  bezeichnung: z.string({ error: "Bitte eine Bezeichnung angeben." }),
  betragCent: z.number({ error: MELDUNG_CENT }).int(MELDUNG_CENT),
  umlagefaehig: z.boolean({ error: "Bitte true oder false angeben." }).optional(),
  schluessel: text(),
  dokumentId: text().describe("Herkunft: Dokument dieser Abrechnung; fehlt = bleibt, null = keine."),
  steuerermaessigung: z
    .enum(["HAUSHALTSNAHE_DIENSTLEISTUNG", "HANDWERKERLEISTUNG"], { error: "Bitte HAUSHALTSNAHE_DIENSTLEISTUNG, HANDWERKERLEISTUNG oder null angeben." })
    .nullable()
    .optional()
    .describe("§ 35a EStG (nur Kennzeichen, keine Berechnung); fehlt = bleibt, null = keins."),
  lohnanteilCent: z
    .number({ error: MELDUNG_CENT })
    .int(MELDUNG_CENT)
    .min(0, MELDUNG_CENT)
    .nullable()
    .optional()
    .describe("Lohnanteil nach § 35a (nur mit Kennzeichen); fehlt = bleibt."),
});

export const ABRECHNUNG_FELDER: Felder = {
  art: z.enum(ABRECHNUNGS_ARTEN, { error: "Bitte HAUSGELD oder NEBENKOSTEN angeben." }).nullable().optional(),
  jahr: z.number({ error: "Bitte ein Jahr als ganze Zahl angeben." }).int().nullable().optional(),
  zeitraumVon: datum(),
  zeitraumBis: datum(),
  mietverhaeltnisId: text().describe("Pflicht bei NEBENKOSTEN: Mietverhältnis derselben Wohnung."),
  grundlageId: text().describe("Nur NEBENKOSTEN: zugrunde liegende HAUSGELD-Abrechnung derselben Wohnung."),
  status: z.enum(ABRECHNUNGS_STATUS, { error: `Bitte einen Status angeben: ${ABRECHNUNGS_STATUS.join(", ")}.` }).optional(),
  gesamtCent: centMitVorzeichen(),
  umlagefaehigCent: centMitVorzeichen(),
  nichtUmlagefaehigCent: centMitVorzeichen(),
  vorauszahlungenCent: centMitVorzeichen(),
  ergebnisCent: centMitVorzeichen().describe("Positiv = Nachzahlung. Leer (null) = aus den Posten vorschlagen."),
  messdienst: text(),
  co2KostenCent: centPositiv(),
  co2AnteilVermieterProzent: z.number({ error: "Bitte eine Zahl von 0 bis 100 angeben." }).min(0).max(100).nullable().optional(),
  co2AnteilVermieterCent: centPositiv().describe("Leer (null) = CO2-Kosten × Prozent."),
  notiz: text(),
  posten: z.array(posten, { error: "Bitte eine Liste von Posten angeben." }).max(200, "Höchstens 200 Posten.").optional()
    .describe("Ersetzt die Liste: Posten mit id werden aktualisiert, ohne id neu angelegt, fehlende entfernt."),
};

const ABRECHNUNG_ANLEGEN_FELDER: Felder = { wohnungId: z.string({ error: "Bitte eine Id angeben." }), ...ABRECHNUNG_FELDER };

/** Außen → Dienst (Euro-Texte, andere Namen). */
const UMBENANNT: Record<string, string> = {
  gesamtCent: "gesamt",
  umlagefaehigCent: "umlagefaehig",
  nichtUmlagefaehigCent: "nichtUmlagefaehig",
  vorauszahlungenCent: "vorauszahlungen",
  ergebnisCent: "ergebnis",
  co2KostenCent: "co2Kosten",
  co2AnteilVermieterProzent: "co2AnteilProzent",
  co2AnteilVermieterCent: "co2Anteil",
};
const NACH_AUSSEN: Record<string, string> = {
  ...Object.fromEntries(Object.entries(UMBENANNT).map(([a, i]) => [i, a])),
  baseVersion: "base_version",
};

/** Ganze Cent mit Vorzeichen → Euro-Text, den der Dienst exakt zurückliest („-1250“ → „-12,50“). */
export function centMitVorzeichenZuText(cent: number): string {
  return `${cent < 0 ? "-" : ""}${centZuText(Math.abs(cent))}`;
}

/** Geprüfte Außen-Eingabe → Eingabe für den Dienst. */
export function abrechnungZuDienst(daten: Record<string, unknown>): Record<string, unknown> {
  const aus: Record<string, unknown> = {};
  for (const [k, w] of Object.entries(daten)) {
    if (w === undefined) continue;
    const name = UMBENANNT[k] ?? k;
    if (k === "posten" && Array.isArray(w)) {
      aus.posten = w.map((p: Record<string, unknown>) => ({
        ...p,
        betrag: centMitVorzeichenZuText(p.betragCent as number),
        betragCent: undefined,
        umlagefaehig: p.umlagefaehig === true,
        ...(p.steuerermaessigung !== undefined ? { steuerermaessigung: p.steuerermaessigung ?? "" } : {}),
        ...(p.lohnanteilCent !== undefined
          ? { lohnanteil: p.lohnanteilCent === null ? "" : centMitVorzeichenZuText(p.lohnanteilCent as number) }
          : {}),
        lohnanteilCent: undefined,
      }));
    } else if (typeof w === "number" && k.endsWith("Cent")) aus[name] = centMitVorzeichenZuText(w);
    else if (typeof w === "number" && k !== "jahr") aus[name] = String(w);
    else aus[name] = w;
  }
  return aus;
}

function feldNachAussen(schluessel: string): string {
  const [kopf, ...rest] = schluessel.split(".");
  if (kopf === "posten" && rest[1] === "betrag") return ["posten", rest[0], "betragCent"].join(".");
  if (kopf === "posten" && rest[1] === "lohnanteil") return ["posten", rest[0], "lohnanteilCent"].join(".");
  return [NACH_AUSSEN[kopf] ?? kopf, ...rest].join(".");
}

async function mitAussenNamen<T>(f: () => Promise<T>): Promise<T> {
  try {
    return await f();
  } catch (fehler) {
    if (!(fehler instanceof EingabeFehler)) throw fehler;
    throw new EingabeFehler(Object.fromEntries(Object.entries(fehler.feldFehler).map(([k, m]) => [feldNachAussen(k), m])), fehler.message);
  }
}

function filterAus(f: Filter) {
  const fehler: Record<string, string> = {};
  const jahr = typeof f.jahr === "string" ? Number(f.jahr) : undefined;
  if (jahr !== undefined && (!/^\d{4}$/.test(String(f.jahr)) || jahr < 1900 || jahr > 2200)) fehler.jahr = "Bitte ein Jahr wie 2025 angeben.";
  if (f.art !== undefined && !(ABRECHNUNGS_ARTEN as readonly string[]).includes(f.art as string)) fehler.art = "Bitte HAUSGELD oder NEBENKOSTEN angeben.";
  if (f.status !== undefined && !(ABRECHNUNGS_STATUS as readonly string[]).includes(f.status as string)) {
    fehler.status = `Eine von ${ABRECHNUNGS_STATUS.join(", ")}.`;
  }
  if (Object.keys(fehler).length > 0) throw new EingabeFehler(fehler, Object.values(fehler)[0]);
  return {
    wohnungId: f.wohnung as string | undefined,
    mietverhaeltnisId: f.mietverhaeltnis as string | undefined,
    jahr,
    art: f.art as string | undefined,
    status: f.status as string | undefined,
  };
}

// ---------------------------------------------------------------------------
// Art
// ---------------------------------------------------------------------------

export const abrechnungen: Art = {
  name: "abrechnungen",
  einzahl: "abrechnung",
  bezeichnung: "Abrechnung",
  filter: [
    { name: "wohnung", typ: "id", beschreibung: "Nur Abrechnungen dieser Wohnung (Id)." },
    { name: "mietverhaeltnis", typ: "id", beschreibung: "Nur Nebenkostenabrechnungen dieses Mietverhältnisses (Id)." },
    { name: "jahr", typ: "text", beschreibung: "Nur dieses Jahr, z. B. 2025." },
    { name: "art", typ: "text", beschreibung: "HAUSGELD oder NEBENKOSTEN." },
    { name: "status", typ: "text", beschreibung: `Eine von ${ABRECHNUNGS_STATUS.join(", ")}.` },
  ],
  anlegenFelder: ABRECHNUNG_ANLEGEN_FELDER,
  aendernFelder: ABRECHNUNG_FELDER,
  blaettern: true,
  liste: (a, f) => seiteAusDienst(f, "Abrechnungen", (b) => listeAbrechnungen(a, filterAus(f), b), abrechnungListeAus),
  hole: async (a, id) => abrechnungDetailAus(await holeAbrechnung(a, id)),
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    const { wohnungId, ...daten } = pruefeEingabe(ABRECHNUNG_ANLEGEN_FELDER, eingabe);
    const neu = await mitAussenNamen(() => legeAbrechnungAn(a, wohnungId as string, abrechnungZuDienst(daten)));
    return abrechnungDetailAus(await holeAbrechnung(a, neu.id));
  },
  // Fehlende Felder (auch Posten) kommen aus dem gespeicherten Stand; Posten mit id bleiben erhalten (samt
  // Herkunft). `status` allein ändert nur den Status; zusammen mit anderen Feldern erst die Felder, dann den Status.
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    if (baseVersion === undefined || baseVersion === null) {
      throw new EingabeFehler({ base_version: "Pflichtfeld: die zuletzt gelesene Version." });
    }
    const { status, ...daten } = pruefeEingabe(ABRECHNUNG_FELDER, eingabe);
    const gespeichert = abrechnungDetailAus(await holeAbrechnung(a, id));
    let version: unknown = baseVersion;
    let felderGespeichert = false;
    if (Object.keys(daten).length > 0 || status === undefined) {
      const { status: _ohne, ...felder } = ABRECHNUNG_FELDER;
      void _ohne;
      const alles = ergaenze(felder, gespeichert, daten);
      const neu = await mitAussenNamen(() => aendereAbrechnung(a, id, baseVersion, abrechnungZuDienst(alles)));
      version = neu.version;
      felderGespeichert = true;
    }
    if (status !== undefined && status !== gespeichert.status) {
      try {
        await mitAussenNamen(() => setzeAbrechnungsStatus(a, id, version, { status }));
      } catch (fehler) {
        // Zwei Schritte: Die Felder sind schon gespeichert – das muss die Meldung sagen, samt neuer Version.
        if (felderGespeichert && fehler instanceof Error) {
          fehler.message = `Felder gespeichert (neue version ${version}), Status nicht: ${fehler.message}`;
        }
        throw fehler;
      }
    } else if (status !== undefined && Object.keys(daten).length === 0 && (await mitAussenNamen(async () => pruefeVersion(baseVersion))) !== gespeichert.version) {
      throw new KonfliktFehler();
    }
    return abrechnungDetailAus(await holeAbrechnung(a, id));
  },
  unterpfade: {
    "ki-vorschlaege": {
      GET: async (a, id) => jsonAntwort((await kiVorschlaegeFuerAbrechnung(a, id)).map(kiVorschlagAus)),
    },
  },
};
