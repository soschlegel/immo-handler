// Arten „darlehen“, „grundsteuer“, „buchungen“ für REST und MCP: lesen, anlegen, ändern (kein Löschen, kein
// Steuer-Report, kein CSV über Keys). Außen: Beträge in Cent, Datum „JJJJ-MM-TT“, Zinssatz als Zahl; die
// Dienste nehmen Euro-Texte. Hier wird nur Form geprüft und umgesetzt, Fachregeln prüfen die Dienste.

import { z } from "zod";
import { datumZuEingabe } from "@/lib/datum";
import { BUCHUNGS_ARTEN, BUCHUNGS_KATEGORIEN } from "@/lib/finanzen";
import { STEUERERMAESSIGUNGEN } from "@/lib/steuer-report";
import { EingabeFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import { leseBuchungFilter } from "@/server/dienste/buchung-filter";
import { aendereBuchung, holeBuchung, legeBuchungAn, listeBuchungen } from "@/server/dienste/buchungen";
import { aendereDarlehen, holeDarlehen, legeDarlehenAn, listeDarlehen } from "@/server/dienste/darlehen";
import { leseFinanzOrt } from "@/server/dienste/finanz-ort";
import { aendereGrundsteuer, holeGrundsteuer, legeGrundsteuerAn, listeGrundsteuer } from "@/server/dienste/grundsteuer";
import type { Art, Filter } from "./arten";
import { seitenHinweis } from "./seiten";
import { centZuText, ergaenze, pruefeEingabe, type Felder } from "./eingabe";

/** Höchstzahl je Seite der Buchungsliste über die API. */
export const MAX_BUCHUNGEN = 200;

// ---------------------------------------------------------------------------
// Eingabe
// ---------------------------------------------------------------------------

const MELDUNG_CENT = "Bitte einen Betrag in Cent als ganze Zahl > 0 angeben, z. B. 85000 für 850,00 €.";
const MELDUNG_DATUM = "Bitte ein Datum als JJJJ-MM-TT angeben.";
const text = () => z.string({ error: "Bitte einen Text oder null angeben." }).nullable().optional();
const cent = () => z.number({ error: MELDUNG_CENT }).int(MELDUNG_CENT).min(0, MELDUNG_CENT).nullable().optional();
const datum = () => z.string({ error: MELDUNG_DATUM }).regex(/^\d{4}-\d{2}-\d{2}$/, MELDUNG_DATUM).nullable().optional();

export const DARLEHEN_FELDER: Felder = {
  bank: text(),
  darlehensnummer: text(),
  betragCent: cent(),
  zinssatzProzent: z.number({ error: "Bitte einen Zinssatz in Prozent als Zahl angeben, z. B. 3.25." }).min(0).nullable().optional(),
  zinsbindungBis: datum(),
  rateCent: cent().describe("Monatliche Rate in Cent."),
  beginn: datum(),
  ende: datum(),
  restschuldCent: cent(),
  restschuldStand: datum().describe("Stichtag der Restschuld."),
  notiz: text(),
};

const ORT_FELDER: Felder = {
  wohnobjektId: text().describe("Genau eines von wohnobjektId und wohnungId; danach fest."),
  wohnungId: text().describe("Genau eines von wohnobjektId und wohnungId; danach fest."),
};

export const GRUNDSTEUER_FELDER: Felder = {
  jahr: z.number({ error: "Bitte ein Jahr als ganze Zahl angeben." }).int().nullable().optional(),
  betragCent: cent().describe("Jahresbetrag in Cent."),
  aktenzeichen: text(),
  notiz: text(),
};

export const BUCHUNG_FELDER: Felder = {
  art: z.enum(BUCHUNGS_ARTEN, { error: "Bitte EINNAHME oder AUSGABE angeben." }).nullable().optional(),
  kategorie: z
    .enum(BUCHUNGS_KATEGORIEN, { error: `Bitte eine Kategorie angeben: ${BUCHUNGS_KATEGORIEN.join(", ")}.` })
    .nullable()
    .optional()
    .describe(
      "Nur EINNAHME: MIETE, NEBENKOSTEN_VORAUSZAHLUNG. Nur AUSGABE: INSTANDHALTUNG, DARLEHENSZINSEN, TILGUNG, GRUNDSTEUER, " +
        "VERSICHERUNG, VERWALTUNG, FAHRTKOSTEN. Beide: NEBENKOSTEN_ABRECHNUNG, HAUSGELD, SONSTIGE.",
    ),
  betragCent: cent().describe("Immer positiv; die Richtung steht in art."),
  datum: datum(),
  beschreibung: text(),
  steuerrelevant: z
    .boolean({ error: "Bitte true oder false angeben." })
    .nullable()
    .optional()
    .describe("Ohne Angabe: Vorgabe der Kategorie (nur TILGUNG false, sonst true – auch NEBENKOSTEN_VORAUSZAHLUNG)."),
  mietverhaeltnisId: text().describe("Nur bei Buchungen an einer Wohnung; muss zu dieser Wohnung gehören."),
  dokumentId: text().describe("Beleg: Dokument desselben Orts (bei einer Wohnung auch ihrer Mietverhältnisse und Abrechnungen)."),
  steuerermaessigung: z
    .enum(STEUERERMAESSIGUNGEN, { error: `Bitte ${STEUERERMAESSIGUNGEN.join(" oder ")} oder null angeben.` })
    .nullable()
    .optional()
    .describe(
      "§ 35a EStG, nur bei AUSGABE: HAUSHALTSNAHE_DIENSTLEISTUNG oder HANDWERKERLEISTUNG (null = keines). Unabhängig von " +
        "steuerrelevant; erscheint im Steuer-Report im Teil für selbst genutzte Einheiten. Am Wohnobjekt nur, wenn es genau eine Einheit hat.",
    ),
  lohnanteilCent: cent().describe("Davon Arbeits-/Lohnanteil in Cent (nur mit steuerermaessigung, höchstens betragCent)."),
};

const DARLEHEN_ANLEGEN_FELDER: Felder = { ...ORT_FELDER, ...DARLEHEN_FELDER };
const GRUNDSTEUER_ANLEGEN_FELDER: Felder = { wohnungId: z.string({ error: "Bitte eine Id angeben." }), ...GRUNDSTEUER_FELDER };
const BUCHUNG_ANLEGEN_FELDER: Felder = { ...ORT_FELDER, ...BUCHUNG_FELDER };

/** Außen „…Cent“/„zinssatzProzent“, im Dienst Euro-Text bzw. Text unter anderem Namen. */
const UMBENANNT: Record<string, string> = {
  betragCent: "betrag",
  rateCent: "rate",
  restschuldCent: "restschuld",
  zinssatzProzent: "zinssatz",
  lohnanteilCent: "lohnanteil",
};
const NACH_AUSSEN: Record<string, string> = {
  ...Object.fromEntries(Object.entries(UMBENANNT).map(([a, i]) => [i, a])),
  baseVersion: "base_version",
};

function zuDienst(daten: Record<string, unknown>): Record<string, unknown> {
  const aus: Record<string, unknown> = {};
  for (const [k, w] of Object.entries(daten)) {
    if (w === undefined) continue;
    const name = UMBENANNT[k] ?? k;
    if (typeof w === "number") aus[name] = k.endsWith("Cent") ? centZuText(w) : String(w);
    else aus[name] = w;
  }
  return aus;
}

async function mitAussenNamen<T>(f: () => Promise<T>): Promise<T> {
  try {
    return await f();
  } catch (fehler) {
    if (!(fehler instanceof EingabeFehler)) throw fehler;
    const felder = Object.fromEntries(Object.entries(fehler.feldFehler).map(([k, m]) => [NACH_AUSSEN[k] ?? k, m]));
    throw new EingabeFehler(felder, fehler.message);
  }
}

function verlangeBaseVersion(baseVersion: unknown) {
  if (baseVersion === undefined || baseVersion === null) {
    throw new EingabeFehler({ base_version: "Pflichtfeld: die zuletzt gelesene Version." });
  }
}

/** Höchstens einer der Filter wohnobjekt / wohnung. */
function ortAusFilter(f: Filter) {
  const angaben = { wohnobjektId: f.wohnobjekt, wohnungId: f.wohnung };
  if (!angaben.wohnobjektId && !angaben.wohnungId) return undefined;
  try {
    return leseFinanzOrt(angaben);
  } catch {
    throw new EingabeFehler({ wohnung: "Höchstens einer der Filter wohnobjekt, wohnung." }, "Höchstens einer der Filter wohnobjekt, wohnung.");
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

type DarlehenRoh = Awaited<ReturnType<typeof legeDarlehenAn>>;
type GrundsteuerRoh = Awaited<ReturnType<typeof legeGrundsteuerAn>>;
type BuchungRoh = Awaited<ReturnType<typeof legeBuchungAn>>;

export function darlehenAus(d: DarlehenRoh) {
  return {
    ...kopf(d),
    wohnobjektId: d.wohnobjektId,
    wohnungId: d.wohnungId,
    bank: d.bank,
    darlehensnummer: d.darlehensnummer,
    betragCent: d.betragCent,
    zinssatzProzent: d.zinssatzProzent === null ? null : Number(d.zinssatzProzent.toString()),
    zinsbindungBis: tag(d.zinsbindungBis),
    rateCent: d.rateCent,
    beginn: tag(d.beginn),
    ende: tag(d.ende),
    restschuldCent: d.restschuldCent,
    restschuldStand: tag(d.restschuldStand),
    notiz: d.notiz,
  };
}

export function grundsteuerAus(g: GrundsteuerRoh) {
  return { ...kopf(g), wohnungId: g.wohnungId, jahr: g.jahr, betragCent: g.betragCent, aktenzeichen: g.aktenzeichen, notiz: g.notiz };
}

export function buchungAus(b: BuchungRoh) {
  return {
    ...kopf(b),
    wohnobjektId: b.wohnobjektId,
    wohnungId: b.wohnungId,
    mietverhaeltnisId: b.mietverhaeltnisId,
    art: b.art,
    kategorie: b.kategorie,
    betragCent: b.betragCent,
    datum: tag(b.datum),
    beschreibung: b.beschreibung,
    steuerrelevant: b.steuerrelevant,
    steuerermaessigung: b.steuerermaessigung,
    lohnanteilCent: b.lohnanteilCent,
    dokumentId: b.dokumentId,
  };
}

// ---------------------------------------------------------------------------
// Arten
// ---------------------------------------------------------------------------

export const darlehen: Art = {
  name: "darlehen",
  einzahl: "darlehen",
  bezeichnung: "Darlehen",
  filter: [
    { name: "wohnobjekt", typ: "id", beschreibung: "Nur Darlehen am Wohnobjekt selbst (Id)." },
    { name: "wohnung", typ: "id", beschreibung: "Nur Darlehen dieser Wohnung (Id)." },
  ],
  anlegenFelder: DARLEHEN_ANLEGEN_FELDER,
  aendernFelder: DARLEHEN_FELDER,
  liste: async (a, f) => (await listeDarlehen(a, { ort: ortAusFilter(f) })).map(darlehenAus),
  hole: async (a, id) => darlehenAus(await holeDarlehen(a, id)),
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    const daten = pruefeEingabe(DARLEHEN_ANLEGEN_FELDER, eingabe);
    return darlehenAus(await mitAussenNamen(() => legeDarlehenAn(a, zuDienst(daten))));
  },
  // Der Dienst ersetzt alle Felder; fehlende kommen aus dem gespeicherten Stand. Der Ort ist fest.
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    verlangeBaseVersion(baseVersion);
    const daten = pruefeEingabe(DARLEHEN_FELDER, eingabe);
    const alles = ergaenze(DARLEHEN_FELDER, darlehenAus(await holeDarlehen(a, id)), daten);
    return darlehenAus(await mitAussenNamen(() => aendereDarlehen(a, id, baseVersion, zuDienst(alles))));
  },
};

export const grundsteuer: Art = {
  name: "grundsteuer",
  einzahl: "grundsteuer",
  bezeichnung: "Grundsteuer",
  filter: [
    { name: "wohnung", typ: "id", beschreibung: "Nur Grundsteuer dieser Wohnung (Id)." },
    { name: "jahr", typ: "text", beschreibung: "Nur dieses Jahr, z. B. 2025." },
  ],
  anlegenFelder: GRUNDSTEUER_ANLEGEN_FELDER,
  aendernFelder: GRUNDSTEUER_FELDER,
  liste: async (a, f) => {
    const jahr = typeof f.jahr === "string" ? Number(f.jahr) : undefined;
    if (jahr !== undefined && (!Number.isInteger(jahr) || jahr < 1900 || jahr > 2200)) {
      throw new EingabeFehler({ jahr: "Bitte ein Jahr wie 2025 angeben." }, "Bitte ein Jahr wie 2025 angeben.");
    }
    return (await listeGrundsteuer(a, { wohnungId: f.wohnung as string | undefined, jahr })).map(grundsteuerAus);
  },
  hole: async (a, id) => grundsteuerAus(await holeGrundsteuer(a, id)),
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    const daten = pruefeEingabe(GRUNDSTEUER_ANLEGEN_FELDER, eingabe);
    return grundsteuerAus(await mitAussenNamen(() => legeGrundsteuerAn(a, zuDienst(daten))));
  },
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    verlangeBaseVersion(baseVersion);
    const daten = pruefeEingabe(GRUNDSTEUER_FELDER, eingabe);
    const alles = ergaenze(GRUNDSTEUER_FELDER, grundsteuerAus(await holeGrundsteuer(a, id)), daten);
    return grundsteuerAus(await mitAussenNamen(() => aendereGrundsteuer(a, id, baseVersion, zuDienst(alles))));
  },
};

export const buchungen: Art = {
  name: "buchungen",
  einzahl: "buchung",
  bezeichnung: "Buchung",
  filter: [
    { name: "jahr", typ: "text", beschreibung: "Nur Buchungen dieses Jahres, z. B. 2025." },
    { name: "wohnobjekt", typ: "id", beschreibung: "Nur Buchungen am Wohnobjekt selbst (Id), ohne die seiner Wohnungen." },
    { name: "wohnung", typ: "id", beschreibung: "Nur Buchungen dieser Wohnung (Id)." },
    { name: "art", typ: "text", beschreibung: "EINNAHME oder AUSGABE." },
    { name: "kategorie", typ: "text", beschreibung: `Eine von ${BUCHUNGS_KATEGORIEN.join(", ")}.` },
    { name: "steuerrelevant", typ: "boolean", beschreibung: "true: nur steuerrelevante, false: nur nicht steuerrelevante." },
    { name: "seite", typ: "text", beschreibung: `Seite (1, 2, …) zu je ${MAX_BUCHUNGEN} Buchungen, neueste zuerst.` },
  ],
  anlegenFelder: BUCHUNG_ANLEGEN_FELDER,
  aendernFelder: BUCHUNG_FELDER,
  // Liefert ein Objekt: eintraege (eine Seite), gesamt, seite, seiten und summen über alle Treffer des Filters.
  liste: async (a, f) => {
    const filter = leseBuchungFilter(f);
    const l = await listeBuchungen(a, { ...filter, proSeite: MAX_BUCHUNGEN });
    return {
      eintraege: l.eintraege.map(buchungAus),
      gesamt: l.gesamt,
      seite: l.seite,
      seiten: l.seiten,
      summen: l.summen,
      hinweis: seitenHinweis(l.seite, l.seiten, l.gesamt, "Buchungen"),
    };
  },
  hole: async (a, id) => buchungAus(await holeBuchung(a, id)),
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    const daten = pruefeEingabe(BUCHUNG_ANLEGEN_FELDER, eingabe);
    return buchungAus(await mitAussenNamen(() => legeBuchungAn(a, zuDienst(daten))));
  },
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    verlangeBaseVersion(baseVersion);
    const daten = pruefeEingabe(BUCHUNG_FELDER, eingabe);
    const alles = ergaenze(BUCHUNG_FELDER, buchungAus(await holeBuchung(a, id)), daten);
    return buchungAus(await mitAussenNamen(() => aendereBuchung(a, id, baseVersion, zuDienst(alles))));
  },
};

export const FINANZ_ARTEN: readonly Art[] = [darlehen, grundsteuer, buchungen];
