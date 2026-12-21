// Art „szenarien“ für REST und MCP (Paket „kaufrechner“): Szenarien des Kaufrechners lesen, anlegen und ändern.
// `get_szenario` liefert das berechnete Ergebnis mit (Finanzierung, Renditen, nötige Miete, höchster Kaufpreis,
// Stresstest, seit „kauf2“ mieteVergleich: Vergleichsmiete, Mietpreisbremse, Kappungsgrenze) – berechnet, nicht
// gespeichert –, damit ein Assistent fragen kann „welche Miete bräuchte ich?“.
// Kaufkandidaten selbst sind Wohnobjekte (Art „wohnobjekte“, Felder status, bundesland, angebotspreisCent,
// anzeigeUrl, Filter status). „In den Bestand übernehmen“ und Löschen gibt es hier nicht (nur Web-Oberfläche).

import { z } from "zod";
import { eingabenStrengSchema, SZENARIO_NUTZUNGEN, type Eingaben, type Ergebnis } from "@/lib/kaufrechner";
import { EingabeFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import { aendereSzenario, holeSzenario, legeSzenarioAn, listeSzenarien } from "@/server/dienste/szenarien";
import type { Art } from "./arten";
import { pruefeEingabe, type Felder } from "./eingabe";
import { alsSeite, leseSeitenWahl } from "./seiten";

const EINGABEN_BESCHREIBUNG =
  "Eingaben als Objekt mit den Blöcken kauf, finanzierung, vermietung, eigennutzung (Geld in Cent, Sätze in Basispunkten: 3,85 % = 385). " +
  "Beim Ändern werden je Block nur die genannten Felder ersetzt, die Liste finanzierung.darlehen als Ganzes. " +
  "kauf: kaufpreisCent, grunderwerbsteuerBp (null = Bundesland), notarGrundbuchBp, maklerBp, sonstigeCent, investitionCent, bodenanteilBp. " +
  "finanzierung: eigenkapitalCent, beginn (JJJJ-MM), darlehen[] mit name, betragCent, sollzinsBp, tilgungsart (tilgung|rate), anfTilgungBp, rateCent, " +
  "zinsbindungJahre, sondertilgungJahrCent, tilgungsfreiMonate, anschlusszinsBp (null = Sollzins + 100). " +
  "vermietung: kaltmieteMonatCent, nichtUmlagefaehigMonatCent, ruecklageQmJahrCent, mietausfallBp, steigerungBp, grenzsteuersatzBp, afaBp (null = Baujahr). " +
  "eigennutzung: ersparteMieteMonatCent, kostenMonatCent. " +
  "miete (Miete im Vergleich): erstbezugNach2014, umfassendModernisiert (Ausnahmen der Mietpreisbremse), vormieteMonatCent, vermietetBeiKauf, aktuelleKaltmieteMonatCent (laufendes Mietverhältnis beim Kauf, Kappungsgrenze).";

const FELDER: Felder = {
  name: z.string({ error: "Bitte einen Namen angeben." }).optional(),
  nutzung: z.enum(SZENARIO_NUTZUNGEN, { error: "Bitte VERMIETUNG oder EIGENNUTZUNG angeben." }).optional(),
  hauptszenario: z.boolean({ error: "Bitte true oder false angeben." }).optional().describe("true macht dieses Szenario zum Hauptszenario des Objekts."),
  eingaben: eingabenStrengSchema.optional().describe(EINGABEN_BESCHREIBUNG),
};
const ANLEGEN_FELDER: Felder = { wohnobjektId: z.string({ error: "Bitte die Id des Wohnobjekts angeben." }), ...FELDER };

interface SzenarioRoh {
  id: string;
  version: number;
  erstelltAm: Date;
  geaendertAm: Date;
  wohnobjektId: string;
  name: string;
  nutzung: string;
  hauptszenario: boolean;
  uebernommenAm: Date | null;
  eingaben: Eingaben;
}

function szenarioAus(s: SzenarioRoh) {
  return {
    id: s.id,
    version: s.version,
    erstelltAm: s.erstelltAm.toISOString(),
    geaendertAm: s.geaendertAm.toISOString(),
    wohnobjektId: s.wohnobjektId,
    name: s.name,
    nutzung: s.nutzung,
    hauptszenario: s.hauptszenario,
    uebernommenAm: s.uebernommenAm?.toISOString() ?? null,
    eingaben: s.eingaben,
  };
}

/** Ergebnis ohne die Jahre je Darlehen (die Summe je Jahr genügt; sonst wird die Antwort sehr lang). */
function ergebnisAus(e: Ergebnis) {
  return {
    ...e,
    finanzierung: { ...e.finanzierung, darlehen: e.finanzierung.darlehen.map(({ jahre: _jahre, ...d }) => d) },
    hinweis: "Überschlagsrechnung mit den gespeicherten Annahmen – keine Steuer- oder Finanzberatung. Geld in Cent, Sätze in Basispunkten.",
  };
}

const MELDUNG_BASE = "Pflichtfeld: die zuletzt gelesene Version.";

export const szenarien: Art = {
  name: "szenarien",
  einzahl: "szenario",
  bezeichnung: "Szenario des Kaufrechners",
  filter: [{ name: "wohnobjekt", typ: "id", beschreibung: "Nur Szenarien dieses Wohnobjekts (Id)." }],
  blaettern: true,
  anlegenFelder: ANLEGEN_FELDER,
  aendernFelder: FELDER,
  liste: async (a, f) => {
    const wahl = leseSeitenWahl(f);
    const l = await listeSzenarien(a, { wohnobjektId: f.wohnobjekt as string | undefined, ...wahl });
    return alsSeite(l.eintraege.map(szenarioAus), l.gesamt, wahl, "Szenarien");
  },
  hole: async (a, id) => {
    const s = await holeSzenario(a, id);
    return { ...szenarioAus(s.szenario), rahmen: s.rahmen, ergebnis: ergebnisAus(s.ergebnis) };
  },
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    return szenarioAus(await legeSzenarioAn(a, pruefeEingabe(ANLEGEN_FELDER, eingabe)));
  },
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    if (baseVersion === undefined || baseVersion === null) throw new EingabeFehler({ base_version: MELDUNG_BASE });
    return szenarioAus(await aendereSzenario(a, id, baseVersion, pruefeEingabe(FELDER, eingabe)));
  },
  hinweisSchreiben: "Übernahme in den Bestand und Löschen gibt es nur in der Web-Oberfläche.",
};
