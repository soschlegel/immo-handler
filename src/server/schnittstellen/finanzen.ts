// Arten „darlehen“, „grundsteuer“, „buchungen“ für REST und MCP: lesen, anlegen, ändern (kein Löschen, kein
// Steuer-Report, kein CSV über Keys). Außen: Beträge in Cent, Datum „JJJJ-MM-TT“, Zinssatz als Zahl; die
// Dienste nehmen Euro-Texte. Hier wird nur Form geprüft und umgesetzt, Fachregeln prüfen die Dienste.

import { z } from "zod";
import { BUCHUNGS_ARTEN, BUCHUNGS_KATEGORIEN } from "@/lib/finanzen";
import { STEUERERMAESSIGUNGEN } from "@/lib/steuer-report";
import { EingabeFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { vorauszahlungsHinweise } from "@/server/dienste/versand-mietzeit";
import { leseBuchungFilter } from "@/server/dienste/buchung-filter";
import { aendereBuchung, holeBuchung, kontoStandZuBuchungen, legeBuchungAn, listeBuchungen } from "@/server/dienste/buchungen";
import { aendereDarlehen, holeDarlehen, legeDarlehenAn, listeDarlehen } from "@/server/dienste/darlehen";
import { leseFinanzOrt } from "@/server/dienste/finanz-ort";
import { aendereGrundsteuer, holeGrundsteuer, legeGrundsteuerAn, listeGrundsteuer } from "@/server/dienste/grundsteuer";
import { aendereAbschreibung, holeAbschreibung, legeAbschreibungAn, listeAbschreibungen } from "@/server/dienste/abschreibungen";
import { formatiereBp } from "@/lib/prozent";
import { MAX_NUTZUNGSDAUER } from "@/lib/steuer/bewegliche";
import type { Art, Filter } from "./arten";
import { leseSeitenNummerWahl, seiteAusDienst, seiteMitNummer } from "./seiten";
import { ergaenze, pruefeEingabe, type Felder } from "./eingabe";
import { datum, mitAussenNamen as mitAussenNamenAllgemein, nachAussen, tag, text, verlangeBaseVersion, zuDienstMitCent } from "./gemeinsam";

/** Höchstzahl je Seite der Buchungsliste über die API. */
export const MAX_BUCHUNGEN = 200;

// ---------------------------------------------------------------------------
// Eingabe
// ---------------------------------------------------------------------------

const MELDUNG_CENT = "Bitte einen Betrag in Cent als ganze Zahl > 0 angeben, z. B. 85000 für 850,00 €.";
const cent = () => z.number({ error: MELDUNG_CENT }).int(MELDUNG_CENT).min(0, MELDUNG_CENT).nullable().optional();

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
  verteilungJahre: z
    .number({ error: "Bitte 2, 3, 4 oder 5 angeben." })
    .int()
    .min(2, "Bitte 2, 3, 4 oder 5 angeben.")
    .max(5, "Bitte 2, 3, 4 oder 5 angeben.")
    .nullable()
    .optional()
    .describe("§ 82b EStDV, nur AUSGABE/INSTANDHALTUNG: Erhaltungsaufwand gleichmäßig auf 2–5 Jahre verteilen (null = nicht verteilt)."),
  restAnsetzenJahr: z
    .number({ error: "Bitte ein Jahr als ganze Zahl angeben." })
    .int()
    .nullable()
    .optional()
    .describe("Nur mit verteilungJahre: Jahr (nach dem Jahr der Zahlung), in dem der noch offene Rest angesetzt wird, z. B. bei Ende der Vermietung."),
};

/** Paket „sperre2“: nur beim Ändern; Rückfrage wie `bestaetigt` beim Kontoabgleich, wird nicht gespeichert. */
const BUCHUNG_AENDERN_FELDER: Felder = {
  ...BUCHUNG_FELDER,
  verteilungBestaetigt: z
    .boolean({ error: "Bitte true oder false angeben." })
    .optional()
    .describe(
      "Nur nach Rückfrage beim Nutzer true: Ist das Jahr der Zahlung abgelaufen, verlangt jede Änderung einer bestehenden Verteilung " +
        "(verteilungJahre, restAnsetzenJahr; auch das Aufheben) diese Bestätigung, sonst 422 – das erste Jahr kann schon erklärt sein.",
    ),
};

/** Paket „steuer“: Abschreibungsreihe (die App rechnet den Jahresbetrag; Satz in Basispunkten, 200 = 2 %). */
export const ABSCHREIBUNG_FELDER: Felder = {
  art: z
    .enum(["GEBAEUDE", "BEWEGLICH"], { error: "Bitte GEBAEUDE oder BEWEGLICH angeben." })
    .nullable()
    .optional()
    .describe(
      "GEBAEUDE (Vorgabe, mit satzBp) oder BEWEGLICH: bewegliches Wirtschaftsgut wie Einbauküche oder Möbel (mit nutzungsdauerJahre; im " +
        "Steuer-Report eigene Rubrik). Nach dem Anlegen fest.",
    ),
  bezeichnung: text().describe("z. B. „Kauf 2024“, „Dachausbau (nachträgliche Herstellungskosten)“ oder „Einbauküche“."),
  bemessungCent: cent().describe("Bemessungsgrundlage in Cent: bei GEBAEUDE der Gebäudeanteil der Anschaffungs- bzw. Herstellungskosten (ohne Boden), bei BEWEGLICH der Kaufpreis einschließlich Umsatzsteuer."),
  satzBp: z
    .number({ error: "Bitte einen Satz in Basispunkten angeben, z. B. 200 für 2 %." })
    .int()
    .min(1)
    .max(10_000)
    .nullable()
    .optional()
    .describe("Nur GEBAEUDE: Satz in Basispunkten, 200 = 2 %, 250 = 2,5 %, 300 = 3 % (§ 7 Abs. 4 EStG). Bei BEWEGLICH null."),
  nutzungsdauerJahre: z
    .number({ error: "Bitte die Nutzungsdauer in ganzen Jahren angeben." })
    .int("Bitte die Nutzungsdauer in ganzen Jahren angeben.")
    .min(1)
    .max(MAX_NUTZUNGSDAUER)
    .nullable()
    .optional()
    .describe(
      "Nur BEWEGLICH: betriebsgewöhnliche Nutzungsdauer in Jahren (Einbauküche 10; Möbel in vermieteten Wohnungen 10 laut AfA-Tabelle Gastgewerbe, 13 wie Büromöbel). Gleiche Jahresbeträge ab dem " +
        "Monat der Anschaffung, im letzten Jahr der Rest (§ 7 Abs. 1 EStG).",
    ),
  beginn: datum().describe("Beginn (Monat der Anschaffung bzw. Fertigstellung zählt voll)."),
  ende: datum().describe("Optional: Ende der Vermietung bzw. Veräußerung, bei BEWEGLICH „abgegangen am“ (Monat zählt noch; der Restwert wird nicht abgesetzt)."),
  dokumentId: text().describe("Optional: Beleg, Dokument desselben Orts (Regel wie bei Buchungen)."),
  notiz: text(),
};
const ABSCHREIBUNG_ANLEGEN_FELDER: Felder = { ...ORT_FELDER, ...ABSCHREIBUNG_FELDER };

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
  bemessungCent: "bemessung",
  satzBp: "satz",
  nutzungsdauerJahre: "nutzungsdauer",
};
const NACH_AUSSEN = nachAussen(Object.fromEntries(Object.entries(UMBENANNT).map(([a, i]) => [i, a])));
const zuDienst = (daten: Record<string, unknown>) => zuDienstMitCent(daten, UMBENANNT);
const mitAussenNamen = <T>(f: () => Promise<T>) => mitAussenNamenAllgemein(f, NACH_AUSSEN);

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
    verteilungJahre: b.verteilungJahre,
    restAnsetzenJahr: b.restAnsetzenJahr,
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
  blaettern: true,
  liste: (a, f) => seiteAusDienst(f, "Darlehen", (b) => listeDarlehen(a, { ort: ortAusFilter(f) }, b), darlehenAus),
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
  hinweisSchreiben: "Steckt die Grundsteuer in einer versendeten oder erledigten Nebenkostenabrechnung, sind jahr und betragCent fest (Fehler 422 mit Grund und Weg); aktenzeichen und notiz bleiben änderbar.",
  anlegenFelder: GRUNDSTEUER_ANLEGEN_FELDER,
  aendernFelder: GRUNDSTEUER_FELDER,
  blaettern: true,
  liste: async (a, f) => {
    const jahr = typeof f.jahr === "string" ? Number(f.jahr) : undefined;
    if (jahr !== undefined && (!Number.isInteger(jahr) || jahr < 1900 || jahr > 2200)) {
      throw new EingabeFehler({ jahr: "Bitte ein Jahr wie 2025 angeben." }, "Bitte ein Jahr wie 2025 angeben.");
    }
    return seiteAusDienst(f, "Grundsteuer-Einträgen", (b) => listeGrundsteuer(a, { wohnungId: f.wohnung as string | undefined, jahr }, b), grundsteuerAus);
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

/** Paket „kaution2“: `hinweise` nur, wenn die Buchung als Vorauszahlung in eine schon versendete Abrechnung fällt. */
async function mitVorauszahlungsHinweis<T extends { id: string }>(a: Akteur, b: T): Promise<T & { hinweise?: string[] }> {
  const hinweise = await vorauszahlungsHinweise(a, [b.id]);
  return hinweise.length > 0 ? { ...b, hinweise } : b;
}

/**
 * Paket „abgleich“: `kontoabgleich` = welcher Teil der Buchung durch Kontoumsätze bezahlt ist (null = kein Umsatz verknüpft;
 * dann ist der Rest der ganze Betrag).
 */
async function mitKontoStand<T extends { id: string; betragCent: number }>(a: Akteur, liste: T[]) {
  const stand = await kontoStandZuBuchungen(a, liste);
  return liste.map((b) => ({ ...b, kontoabgleich: stand.get(b.id) ?? null }));
}

export const buchungen: Art = {
  name: "buchungen",
  einzahl: "buchung",
  bezeichnung: "Buchung",
  holeBeschreibung: "kontoabgleich nennt, welcher Teil durch Kontoumsätze bezahlt ist (verknuepftCent, restCent, umsaetze; null = kein Umsatz verknüpft).",
  filter: [
    { name: "jahr", typ: "text", beschreibung: "Nur Buchungen dieses Jahres, z. B. 2025." },
    { name: "wohnobjekt", typ: "id", beschreibung: "Nur Buchungen am Wohnobjekt selbst (Id), ohne die seiner Wohnungen." },
    { name: "wohnung", typ: "id", beschreibung: "Nur Buchungen dieser Wohnung (Id)." },
    { name: "art", typ: "text", beschreibung: "EINNAHME oder AUSGABE." },
    { name: "kategorie", typ: "text", beschreibung: `Eine von ${BUCHUNGS_KATEGORIEN.join(", ")}.` },
    { name: "steuerrelevant", typ: "boolean", beschreibung: "true: nur steuerrelevante, false: nur nicht steuerrelevante." },
    { name: "beleg", typ: "text", beschreibung: "ohne: nur Ausgaben ohne Beleg (dieselbe Regel wie die Lücken der Jahresmappe)." },
    { name: "seite", typ: "text", beschreibung: `Seite (1, 2, …) zu je anzahl (Standard ${MAX_BUCHUNGEN}) Buchungen, neueste zuerst; offset hat Vorrang.` },
  ],
  blaettern: true,
  anlegenFelder: BUCHUNG_ANLEGEN_FELDER,
  aendernFelder: BUCHUNG_AENDERN_FELDER,
  // Liefert eine Seite (eintraege, gesamt, offset, anzahl, weiter, hinweis), dazu seite, seiten und summen über alle Treffer.
  liste: async (a, f) => {
    const filter = leseBuchungFilter(f);
    const l = await listeBuchungen(a, { ...filter, ...leseSeitenNummerWahl(f) });
    return { ...seiteMitNummer({ ...l, eintraege: await mitKontoStand(a, l.eintraege.map(buchungAus)) }, "Buchungen"), summen: l.summen };
  },
  hole: async (a, id) => (await mitKontoStand(a, [buchungAus(await holeBuchung(a, id))]))[0],
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    const daten = pruefeEingabe(BUCHUNG_ANLEGEN_FELDER, eingabe);
    return mitVorauszahlungsHinweis(a, buchungAus(await mitAussenNamen(() => legeBuchungAn(a, zuDienst(daten)))));
  },
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    verlangeBaseVersion(baseVersion);
    const daten = pruefeEingabe(BUCHUNG_AENDERN_FELDER, eingabe);
    const alles = ergaenze(BUCHUNG_FELDER, buchungAus(await holeBuchung(a, id)), daten);
    return mitVorauszahlungsHinweis(a, buchungAus(await mitAussenNamen(() => aendereBuchung(a, id, baseVersion, zuDienst(alles)))));
  },
};

type AbschreibungRoh = Awaited<ReturnType<typeof legeAbschreibungAn>>;

export function abschreibungAus(a: AbschreibungRoh) {
  return {
    ...kopf(a),
    wohnobjektId: a.wohnobjektId,
    wohnungId: a.wohnungId,
    bezeichnung: a.bezeichnung,
    bemessungCent: a.bemessungCent,
    art: a.art,
    satzBp: a.art === "BEWEGLICH" ? null : a.satzBp,
    nutzungsdauerJahre: a.nutzungsdauerJahre,
    dokumentId: a.dokumentId,
    beginn: tag(a.beginn),
    ende: tag(a.ende),
    notiz: a.notiz,
    szenarioId: a.szenarioId,
  };
}

/** Außen Basispunkte, im Dienst Prozent-Text („2,5“). */
function abschreibungZuDienst(daten: Record<string, unknown>) {
  const { satzBp, ...rest } = daten;
  return { ...zuDienst(rest), ...(typeof satzBp === "number" ? { satz: formatiereBp(satzBp, "ohneNullen").replace("\u00a0%", "") } : {}) };
}

export const abschreibungen: Art = {
  name: "abschreibungen",
  einzahl: "abschreibung",
  bezeichnung: "Abschreibungsreihe (Gebäude oder bewegliches Wirtschaftsgut)",
  hinweisSchreiben: "Die App rechnet den Jahresbetrag und gibt ihn nur im Steuer-Report und in der Jahresmappe aus; sie ist keine Steuerberatung. Nutzungsdauer und Aufteilung (Einbauküche samt Geräten ist ein Wirtschaftsgut, BFH IX R 14/15) mit dem Nutzer klären.",
  filter: [
    { name: "wohnobjekt", typ: "id", beschreibung: "Nur Reihen am Wohnobjekt selbst (Id)." },
    { name: "wohnung", typ: "id", beschreibung: "Nur Reihen dieser Einheit (Id)." },
  ],
  anlegenFelder: ABSCHREIBUNG_ANLEGEN_FELDER,
  aendernFelder: ABSCHREIBUNG_FELDER,
  blaettern: true,
  liste: (a, f) => seiteAusDienst(f, "Abschreibungsreihen", (b) => listeAbschreibungen(a, { ort: ortAusFilter(f) }, b), abschreibungAus),
  hole: async (a, id) => abschreibungAus(await holeAbschreibung(a, id)),
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    const daten = pruefeEingabe(ABSCHREIBUNG_ANLEGEN_FELDER, eingabe);
    return abschreibungAus(await mitAussenNamen(() => legeAbschreibungAn(a, abschreibungZuDienst(daten))));
  },
  // Der Dienst ersetzt alle Felder; fehlende kommen aus dem gespeicherten Stand. Der Ort ist fest.
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    verlangeBaseVersion(baseVersion);
    const daten = pruefeEingabe(ABSCHREIBUNG_FELDER, eingabe);
    const alles = ergaenze(ABSCHREIBUNG_FELDER, abschreibungAus(await holeAbschreibung(a, id)), daten);
    return abschreibungAus(await mitAussenNamen(() => aendereAbschreibung(a, id, baseVersion, abschreibungZuDienst(alles))));
  },
};

export const FINANZ_ARTEN: readonly Art[] = [
  darlehen,
  grundsteuer,
  buchungen,
  abschreibungen,
];
