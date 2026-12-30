// Art „abrechnungen“ für REST und MCP: lesen (mit Posten, CO2-Feldern und Dokument-Verweisen), anlegen, ändern
// (Posten per Id abgleichen wie im Dienst), Status über PATCH. Nur REST: KI-Vorschläge lesen. Übernehmen eines
// KI-Vorschlags bleibt der Web-Oberfläche vorbehalten (Bestätigung durch einen Menschen). Kein Löschen.

import { z } from "zod";
import { EingabeFehler, KonfliktFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { holeAbrechnungsHinweise } from "@/server/dienste/nebenkosten-stand";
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
import { VORAUSZAHLUNG_GRUNDLAGEN } from "@/lib/nebenkosten/ergebnis";
import { AUFTEILUNGEN } from "@/lib/nebenkosten/kostenarten";
import { UMLAGESCHLUESSEL } from "@/lib/nebenkosten/schluessel";
import type { Art, Filter } from "./arten";
import { zugeordnetAus } from "./vorgang";
import { centZuText, ergaenze, pruefeEingabe, type Felder } from "./eingabe";
import { jsonAntwort } from "./json-antwort";
import { seiteAusDienst } from "./seiten";
import { datum, mitAussenNamen as mitAussenNamenAllgemein, text, verlangeBaseVersion } from "./gemeinsam";
import { abrechnungDetailAus, abrechnungListeAus, kiVorschlagAus } from "./abrechnungen-ausgabe";

// Ausgabe steht in abrechnungen-ausgabe.ts; hier weitergereicht für bestehende Importe.
export { abrechnungAus, abrechnungDetailAus, abrechnungListeAus, kiVorschlagAus } from "./abrechnungen-ausgabe";

// ---------------------------------------------------------------------------
// Eingabe
// ---------------------------------------------------------------------------

const MELDUNG_CENT = "Bitte einen Betrag in Cent als ganze Zahl angeben, z. B. 85000 für 850,00 € (negativ = Guthaben).";
const centMitVorzeichen = () => z.number({ error: MELDUNG_CENT }).int(MELDUNG_CENT).nullable().optional();
const centPositiv = () =>
  z.number({ error: "Bitte einen Betrag in Cent als ganze Zahl ≥ 0 angeben." }).int().min(0, "Bitte einen Betrag ≥ 0 angeben.").nullable().optional();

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
  // Paket „nebenkosten“: strukturierte Angaben, alle optional (fehlt = bleibt, null = keine)
  kostenart: z.number({ error: "Bitte eine Kostenart 1–17 angeben." }).int().min(1).max(17).nullable().optional().describe("Kostenart nach § 2 BetrKV (1–17); fehlt = bleibt."),
  umlageschluessel: z.enum(UMLAGESCHLUESSEL, { error: `Bitte einen Schlüssel angeben: ${UMLAGESCHLUESSEL.join(", ")}.` }).nullable().optional(),
  gesamtbetragCent: z.number({ error: MELDUNG_CENT }).int(MELDUNG_CENT).nullable().optional().describe("Gesamtbetrag der Abrechnungseinheit (Haus, WEG)."),
  anteilZaehler: z.number().min(0).nullable().optional().describe("Anteil der Einheit: Menge (z. B. m², Personentage, Miteigentum)."),
  anteilNenner: z.number().positive().nullable().optional(),
  aufteilung: z.enum(AUFTEILUNGEN, { error: `Bitte ${AUFTEILUNGEN.join(", ")} angeben.` }).nullable().optional().describe("Aufteilung bei Mieterwechsel."),
  zeitZaehler: z.number().min(0).nullable().optional().describe("Zeitanteil: Tage, Gradtag-Einheiten oder Verbrauch des Mietverhältnisses."),
  zeitNenner: z.number().positive().nullable().optional(),
  aufteilungVermerk: text(),
  mengenEinheit: text().describe("Einheit der Mengen im Anteil, z. B. „m³“, „kWh“ oder „Einheiten“ (höchstens 20 Zeichen); fehlt = bleibt."),
});

export const ABRECHNUNG_FELDER: Felder = {
  art: z.enum(ABRECHNUNGS_ARTEN, { error: "Bitte HAUSGELD oder NEBENKOSTEN angeben." }).nullable().optional(),
  jahr: z.number({ error: "Bitte ein Jahr als ganze Zahl angeben." }).int().nullable().optional(),
  zeitraumVon: datum(),
  zeitraumBis: datum(),
  mietverhaeltnisId: text().describe("Pflicht bei NEBENKOSTEN: Mietverhältnis derselben Wohnung."),
  grundlageId: text().describe("Nur NEBENKOSTEN: zugrunde liegende HAUSGELD-Abrechnung derselben Wohnung."),
  status: z.enum(ABRECHNUNGS_STATUS, { error: `Bitte einen Status angeben: ${ABRECHNUNGS_STATUS.join(", ")}.` }).optional()
    .describe("VERSENDET oder ERLEDIGT stellt das Ergebnis ins Mietkonto. Nebenkosten mit 0 € Kosten (umlagefaehigCent 0, oder leer bei einem Guthaben) werden dabei abgelehnt (422); das bestätigt nur ein Mensch in der Web-Oberfläche."),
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
  personen: z.number({ error: "Bitte eine Personenzahl von 1 bis 99 angeben." }).int().min(1).max(99).nullable().optional().describe("Personenzahl für diese Abrechnung (null = vom Mietverhältnis)."),
  vorauszahlungGrundlage: z.enum(VORAUSZAHLUNG_GRUNDLAGEN, { error: `Bitte ${VORAUSZAHLUNG_GRUNDLAGEN.join(", ")} angeben.` }).nullable().optional()
    .describe("Wogegen abgerechnet wird: SOLL (laut Mietstufen), GEZAHLT (Buchungen) oder EIGEN (vorauszahlungenCent)."),
  ruecklageZufuehrungCent: centPositiv().describe("Nur HAUSGELD: Zuführung zur Erhaltungsrücklage, Anteil der Einheit (fehlt = bleibt, null = nicht angegeben)."),
  ruecklageEntnahmeCent: centPositiv().describe("Nur HAUSGELD: aus der Rücklage bezahlte Erhaltungsmaßnahmen, Anteil der Einheit (fehlt = bleibt)."),
  ruecklageStandCent: centPositiv().describe("Nur HAUSGELD: Stand der Rücklage am Jahresende, Anteil der Einheit (nur Anzeige)."),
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
  ruecklageZufuehrungCent: "ruecklageZufuehrung",
  ruecklageEntnahmeCent: "ruecklageEntnahme",
  ruecklageStandCent: "ruecklageStand",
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
        ...(p.gesamtbetragCent !== undefined
          ? { gesamtbetrag: p.gesamtbetragCent === null ? null : centMitVorzeichenZuText(p.gesamtbetragCent as number) }
          : {}),
        gesamtbetragCent: undefined,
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
  if (kopf === "posten" && rest[1] === "gesamtbetrag") return ["posten", rest[0], "gesamtbetragCent"].join(".");
  return [NACH_AUSSEN[kopf] ?? kopf, ...rest].join(".");
}

const mitAussenNamen = <T>(f: () => Promise<T>) => mitAussenNamenAllgemein(f, feldNachAussen);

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

const holeMitHinweisen = async (a: Akteur, id: string) => abrechnungDetailAus(await holeAbrechnung(a, id), await holeAbrechnungsHinweise(a, id));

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
  holeBeschreibung: "hinweise nennt, was vor dem Versand zu prüfen ist (Frist, Stichtag bei Kabelgebühren, fehlende CO2-Angaben, Fernablesung, abweichender Umlageschlüssel …), je mit kennung, text und betroffenen Posten; entschieden wird nur in der Web-Oberfläche.",
  hole: async (a, id) => ({ ...(await holeMitHinweisen(a, id)), zugeordnet: await zugeordnetAus(a, { art: "abrechnung", id }) }),
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    const { wohnungId, ...daten } = pruefeEingabe(ABRECHNUNG_ANLEGEN_FELDER, eingabe);
    const neu = await mitAussenNamen(() => legeAbrechnungAn(a, wohnungId as string, abrechnungZuDienst(daten)));
    return holeMitHinweisen(a, neu.id);
  },
  // Fehlende Felder (auch Posten) kommen aus dem gespeicherten Stand; Posten mit id bleiben erhalten (samt
  // Herkunft). `status` allein ändert nur den Status; zusammen mit anderen Feldern erst die Felder, dann den Status.
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    verlangeBaseVersion(baseVersion);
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
    return holeMitHinweisen(a, id);
  },
  unterpfade: {
    "ki-vorschlaege": {
      GET: async (a, id) => jsonAntwort((await kiVorschlaegeFuerAbrechnung(a, id)).map(kiVorschlagAus)),
    },
  },
};
