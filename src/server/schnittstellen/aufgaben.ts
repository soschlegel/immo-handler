// Arten „aufgaben“ und „vertraege“ für REST und MCP: lesen (Listen mit Filtern und Seiten), anlegen, ändern
// (Statuswechsel einer Aufgabe über update_aufgabe bzw. PATCH); kein Löschen. Außen: Beträge in Cent, Datum
// „JJJJ-MM-TT“, Monate als ganze Zahl; die Dienste nehmen Texte. Fachregeln prüfen die Dienste.

import { z } from "zod";
import { AUFGABEN_PRIORITAETEN, AUFGABEN_STATUS } from "@/lib/aufgaben";
import { VERTRAGS_KATEGORIEN } from "@/lib/vertraege";
import { verlangeSchreiben } from "@/server/access/pruefen";
import { aendereAufgabe, holeAufgabe, legeAufgabeAn, listeAufgaben } from "@/server/dienste/aufgaben";
import { leseAufgabenFilter } from "@/server/dienste/aufgaben-filter";
import { aendereVertrag, holeVertrag, legeVertragAn, leseVertragsFilter, listeVertraege } from "@/server/dienste/vertraege";
import type { Art } from "./arten";
import { zugeordnetAus } from "./vorgang";
import { leseSeitenNummerWahl, seiteMitNummer } from "./seiten";
import { ergaenze, pruefeEingabe, type Felder } from "./eingabe";
import { datum, kopf, mitAussenNamen as mitAussenNamenAllgemein, nachAussen, tag, text, verlangeBaseVersion, zuDienstMitCent } from "./gemeinsam";

/** Höchstzahl je Seite über die API. */
export const MAX_JE_SEITE = 200;

// ---------------------------------------------------------------------------
// Eingabe
// ---------------------------------------------------------------------------

const MELDUNG_CENT = "Bitte einen Betrag in Cent als ganze Zahl ≥ 0 angeben, z. B. 48000 für 480,00 €.";
const MELDUNG_MONATE = "Bitte eine ganze Zahl von Monaten angeben.";
const cent = () => z.number({ error: MELDUNG_CENT }).int(MELDUNG_CENT).min(0, MELDUNG_CENT).nullable().optional();
const monate = () => z.number({ error: MELDUNG_MONATE }).int(MELDUNG_MONATE).nullable().optional();

const ORT_FELDER: Felder = {
  wohnobjektId: text().describe("Genau eines von wohnobjektId und wohnungId; danach fest."),
  wohnungId: text().describe("Genau eines von wohnobjektId und wohnungId; danach fest."),
};

export const AUFGABE_FELDER: Felder = {
  titel: text(),
  beschreibung: text(),
  status: z
    .enum(AUFGABEN_STATUS, { error: `Bitte einen Status angeben: ${AUFGABEN_STATUS.join(", ")}.` })
    .nullable()
    .optional()
    .describe("OFFEN (Standard), IN_ARBEIT, WARTET, ERLEDIGT. erledigtAm wird beim Wechsel auf ERLEDIGT gesetzt und beim Zurücksetzen geleert."),
  prioritaet: z
    .enum(AUFGABEN_PRIORITAETEN, { error: `Bitte eine Priorität angeben: ${AUFGABEN_PRIORITAETEN.join(", ")}.` })
    .nullable()
    .optional()
    .describe("NIEDRIG, MITTEL (Standard), HOCH, DRINGEND."),
  kategorie: text().describe("Freier Text, z. B. Heizung."),
  faelligAm: datum(),
  mietverhaeltnisId: text().describe("Nur bei Aufgaben an einer Wohnung; muss zu dieser Wohnung gehören."),
  kontaktId: text().describe("Zuständig: ein Kontakt des Wohnobjekts (bei einer Wohnung: ihres Wohnobjekts) oder ein allgemeiner Kontakt."),
  emailId: text().describe("E-Mail, aus der die Aufgabe entstand. Sie zählt an der Aufgabe unter zugeordnet mit; an der E-Mail selbst ändert sich nichts."),
};

export const VERTRAG_FELDER: Felder = {
  kategorie: z
    .enum(VERTRAGS_KATEGORIEN, { error: `Bitte eine Kategorie angeben: ${VERTRAGS_KATEGORIEN.join(", ")}.` })
    .nullable()
    .optional(),
  name: text(),
  anbieter: text(),
  vertragsnummer: text(),
  beginn: datum(),
  ende: datum(),
  kuendigungsfristMonate: monate().describe("Kündigungsfrist in Monaten vor dem Ende (0 bis 120)."),
  verlaengerungMonate: monate().describe("Verlängert sich ohne Kündigung automatisch um so viele Monate (1 bis 120); braucht ende."),
  jahreskostenCent: cent(),
  umlagefaehig: z.boolean({ error: "Bitte true oder false angeben." }).nullable().optional().describe("Reine Angabe; Standard false."),
  // Paket „weiterlaufen“
  sollWeiterlaufen: z.boolean({ error: "Bitte true oder false angeben." }).nullable().optional().describe("true: Der Vertrag soll weiterlaufen, keine Hinweise auf Kündigungstermine (handeln ist dann false). Standard false."),
  nichtKuendigenTermin: datum().describe("„Diesmal nicht kündigen“: genau der geltende kuendigungBis; der Vertrag meldet sich erst zum nächsten Kündigungstermin wieder. null = aufheben."),
  notiz: text(),
  dokumentId: text().describe("Beleg: bei einem Ort ein Dokument dieses Orts, ohne Ort ein beliebiges Dokument."),
};

const AUFGABE_ANLEGEN_FELDER: Felder = { ...ORT_FELDER, ...AUFGABE_FELDER };
const VERTRAG_ANLEGEN_FELDER: Felder = {
  wohnobjektId: text().describe("Höchstens eines von wohnobjektId und wohnungId; ohne beide gilt der Vertrag übergreifend. Danach fest."),
  wohnungId: text().describe("Höchstens eines von wohnobjektId und wohnungId; ohne beide gilt der Vertrag übergreifend. Danach fest."),
  ...VERTRAG_FELDER,
};

const UMBENANNT: Record<string, string> = { jahreskostenCent: "jahreskosten" };
const NACH_AUSSEN = nachAussen({ jahreskosten: "jahreskostenCent" });
const zuDienst = (daten: Record<string, unknown>) => zuDienstMitCent(daten, UMBENANNT);
const mitAussenNamen = <T>(f: () => Promise<T>) => mitAussenNamenAllgemein(f, NACH_AUSSEN);

// ---------------------------------------------------------------------------
// Ausgabe
// ---------------------------------------------------------------------------


type AufgabeRoh = Awaited<ReturnType<typeof legeAufgabeAn>>;
type VertragRoh = Awaited<ReturnType<typeof legeVertragAn>>;

export function aufgabeAus(a: AufgabeRoh) {
  return {
    ...kopf(a),
    wohnobjektId: a.wohnobjektId,
    wohnungId: a.wohnungId,
    mietverhaeltnisId: a.mietverhaeltnisId,
    kontaktId: a.kontaktId,
    emailId: a.emailId,
    titel: a.titel,
    beschreibung: a.beschreibung,
    status: a.status,
    prioritaet: a.prioritaet,
    kategorie: a.kategorie,
    faelligAm: tag(a.faelligAm),
    erledigtAm: tag(a.erledigtAm),
    // Paket „kuendigung“: Vorgang, aus dem eine Aufgabe zum Auszug entstand (nur lesen)
    kuendigungId: a.kuendigungId,
    aufhebungsvertragId: a.aufhebungsvertragId,
  };
}

/** Mit `stand` (aus holeVertrag/listeVertraege) zusätzlich nächstes Ende, Kündigungstermin und Handlungsbedarf. */
export function vertragAus(v: VertragRoh & { stand?: { naechstesEnde: Date | null; kuendigungBis: Date | null; handeln: boolean } }) {
  return {
    ...kopf(v),
    wohnobjektId: v.wohnobjektId,
    wohnungId: v.wohnungId,
    kategorie: v.kategorie,
    name: v.name,
    anbieter: v.anbieter,
    vertragsnummer: v.vertragsnummer,
    beginn: tag(v.beginn),
    ende: tag(v.ende),
    kuendigungsfristMonate: v.kuendigungsfristMonate,
    verlaengerungMonate: v.verlaengerungMonate,
    jahreskostenCent: v.jahreskostenCent,
    umlagefaehig: v.umlagefaehig,
    sollWeiterlaufen: v.sollWeiterlaufen,
    nichtKuendigenTermin: tag(v.nichtKuendigenTermin),
    notiz: v.notiz,
    dokumentId: v.dokumentId,
    ...(v.stand
      ? { naechstesEnde: tag(v.stand.naechstesEnde), kuendigungBis: tag(v.stand.kuendigungBis), handeln: v.stand.handeln }
      : {}),
  };
}

// ---------------------------------------------------------------------------
// Arten
// ---------------------------------------------------------------------------

export const aufgaben: Art = {
  name: "aufgaben",
  einzahl: "aufgabe",
  bezeichnung: "Aufgabe",
  filter: [
    { name: "status", typ: "text", beschreibung: "OFFEN, IN_ARBEIT, WARTET, ERLEDIGT oder offen (alle außer ERLEDIGT)." },
    { name: "prioritaet", typ: "text", beschreibung: "NIEDRIG, MITTEL, HOCH oder DRINGEND." },
    { name: "wohnobjekt", typ: "id", beschreibung: "Nur Aufgaben am Wohnobjekt selbst (Id), ohne die seiner Wohnungen." },
    { name: "wohnung", typ: "id", beschreibung: "Nur Aufgaben dieser Wohnung (Id)." },
    { name: "faellig", typ: "text", beschreibung: "ueberfaellig (vor heute) oder bald (heute bis in 7 Tagen); nur nicht erledigte." },
    { name: "seite", typ: "text", beschreibung: `Seite (1, 2, …) zu je anzahl (Standard ${MAX_JE_SEITE}), fälligste zuerst; offset hat Vorrang.` },
  ],
  blaettern: true,
  anlegenFelder: AUFGABE_ANLEGEN_FELDER,
  aendernFelder: AUFGABE_FELDER,
  // Liefert eine Seite (eintraege, gesamt, offset, anzahl, weiter, hinweis), dazu seite und seiten.
  liste: async (a, f) => {
    const l = await listeAufgaben(a, { ...leseAufgabenFilter(f), ...leseSeitenNummerWahl(f) });
    return seiteMitNummer({ ...l, eintraege: l.eintraege.map(aufgabeAus) }, "Aufgaben");
  },
  hole: async (a, id) => ({ ...aufgabeAus(await holeAufgabe(a, id)), zugeordnet: await zugeordnetAus(a, { art: "aufgabe", id }) }),
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    const daten = pruefeEingabe(AUFGABE_ANLEGEN_FELDER, eingabe);
    return aufgabeAus(await mitAussenNamen(() => legeAufgabeAn(a, zuDienst(daten))));
  },
  // Der Dienst ersetzt alle Felder; fehlende kommen aus dem gespeicherten Stand. Der Ort ist fest.
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    verlangeBaseVersion(baseVersion);
    const daten = pruefeEingabe(AUFGABE_FELDER, eingabe);
    const alles = ergaenze(AUFGABE_FELDER, aufgabeAus(await holeAufgabe(a, id)), daten);
    return aufgabeAus(await mitAussenNamen(() => aendereAufgabe(a, id, baseVersion, zuDienst(alles))));
  },
};

export const vertraege: Art = {
  name: "vertraege",
  einzahl: "vertrag",
  bezeichnung: "Vertrag",
  filter: [
    { name: "kategorie", typ: "text", beschreibung: `Eine von ${VERTRAGS_KATEGORIEN.join(", ")}.` },
    { name: "wohnobjekt", typ: "id", beschreibung: "Nur Verträge am Wohnobjekt selbst (Id)." },
    { name: "wohnung", typ: "id", beschreibung: "Nur Verträge dieser Wohnung (Id)." },
    { name: "handeln", typ: "boolean", beschreibung: "true: nur Verträge mit Kündigungstermin in den nächsten 90 Tagen, ohne die mit sollWeiterlaufen oder mit nichtKuendigenTermin zu diesem Termin." },
    { name: "seite", typ: "text", beschreibung: `Seite (1, 2, …) zu je anzahl (Standard ${MAX_JE_SEITE}); offset hat Vorrang.` },
  ],
  blaettern: true,
  anlegenFelder: VERTRAG_ANLEGEN_FELDER,
  aendernFelder: VERTRAG_FELDER,
  // Liefert eine Seite (eintraege, gesamt, offset, anzahl, weiter, hinweis), dazu seite, seiten und summeJahreskostenCent (alle Treffer).
  liste: async (a, f) => {
    const l = await listeVertraege(a, { ...leseVertragsFilter(f), ...leseSeitenNummerWahl(f) });
    return { ...seiteMitNummer({ ...l, eintraege: l.eintraege.map(vertragAus) }, "Verträge"), summeJahreskostenCent: l.summeJahreskostenCent };
  },
  hole: async (a, id) => vertragAus(await holeVertrag(a, id)),
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    const daten = pruefeEingabe(VERTRAG_ANLEGEN_FELDER, eingabe);
    const v = await mitAussenNamen(() => legeVertragAn(a, zuDienst(daten)));
    return vertragAus(await holeVertrag(a, v.id));
  },
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    verlangeBaseVersion(baseVersion);
    const daten = pruefeEingabe(VERTRAG_FELDER, eingabe);
    const alles = ergaenze(VERTRAG_FELDER, vertragAus(await holeVertrag(a, id)), daten);
    await mitAussenNamen(() => aendereVertrag(a, id, baseVersion, zuDienst(alles)));
    return vertragAus(await holeVertrag(a, id));
  },
};

export const AUFGABEN_ARTEN: readonly Art[] = [aufgaben, vertraege];
