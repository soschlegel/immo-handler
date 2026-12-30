// Art „neuvermietungen“ für REST und MCP (Paket „neuvermietung“): lesen und das Angebot ändern (bis 0.2.95 ließen sich Miete, Kaution und „frei
// ab“ über das Exposé setzen). Beginnen, Abschließen, Abbrechen und Absagen gibt es nur in der Web-Oberfläche. Von Interessenten steht hier nur
// die Zahl je Stand, nie ein Name.

import { z } from "zod";
import { bruttokaltmieteCent, EINKOMMENS_FRAGEN, TIERE } from "@/lib/neuvermietung/angebot";
import { verlangeSchreiben } from "@/server/access/pruefen";
import { aendereAngebot, holeNeuvermietung, listeNeuvermietungen, type NeuvermietungZeile } from "@/server/dienste/neuvermietungen";
import { leseNeuvermietungFilter } from "@/server/dienste/neuvermietungen-schemata";
import type { Art } from "./arten";
import { zugeordnetAus } from "./vorgang";
import { centZuText, pruefeEingabe, type Felder } from "./eingabe";
import { datum, kopf, mitAussenNamen, nachAussen, tag, text, verlangeBaseVersion } from "./gemeinsam";
import { leseSeitenNummerWahl, seiteMitNummer } from "./seiten";

const MELDUNG_CENT = "Bitte einen Betrag in Cent als ganze Zahl ≥ 0 angeben, z. B. 85000 für 850,00 €.";
const cent = () => z.number({ error: MELDUNG_CENT }).int(MELDUNG_CENT).min(0, MELDUNG_CENT).nullable().optional();
const jaNein = () => z.boolean({ error: "Bitte true oder false angeben." }).optional();

const AENDERN: Felder = {
  kaltmieteCent: cent().describe("Angebotene Kaltmiete monatlich in Cent."),
  kalteNebenkostenCent: cent().describe("Vorauszahlung auf die Betriebskosten ohne Heizung, monatlich in Cent."),
  heizkostenCent: cent().describe("Vorauszahlung auf Heizung und Warmwasser, monatlich in Cent; null = nicht getrennt bekannt."),
  haushaltsstromCent: cent().describe("Strom der Wohnung, nur wenn er über die Nebenkosten läuft, monatlich in Cent; nie Allgemeinstrom."),
  kautionCent: cent(),
  freiAb: datum().describe("Frühester Einzug; null = nach Vereinbarung."),
  tiere: z.enum(TIERE, { error: `Bitte ${TIERE.join(", ")} oder null angeben.` }).nullable().optional(),
  linkAnschrift: jaNein().describe("Vorgabe für Links ab der Selbstauskunft: Anschrift der Einheit zeigen."),
  linkZimmer: jaNein(),
  linkFlaeche: jaNein(),
  einkommensFrage: z.enum(EINKOMMENS_FRAGEN, { error: `Bitte ${EINKOMMENS_FRAGEN.join(" oder ")} angeben.` }).optional(),
  schwelleCent: cent().describe("Betrag der Einkommensfrage; null = Vorschlag der App (das Dreifache der Warmmiete)."),
  notiz: text().describe("Interne Notiz; bleibt nach dem Löschen der Interessenten stehen, deshalb keine Namen."),
};
const CENT: Record<string, string> = { kaltmieteCent: "kaltmiete", kalteNebenkostenCent: "kalteNebenkosten", heizkostenCent: "heizkosten", haushaltsstromCent: "haushaltsstrom", kautionCent: "kaution", schwelleCent: "schwelle" };

function neuvermietungAus(x: NeuvermietungZeile) {
  return {
    ...kopf(x),
    wohnungId: x.wohnungId,
    einheit: `${x.wohnung.wohnobjekt.name} · ${x.wohnung.bezeichnung}`,
    zustand: x.offen ? "OFFEN" : "ABGESCHLOSSEN",
    begonnenAm: tag(x.begonnenAm),
    abgeschlossenAm: tag(x.abgeschlossenAm),
    abschluss: x.abschluss,
    mietverhaeltnisId: x.mietverhaeltnisId,
    kaltmieteCent: x.kaltmieteCent,
    kalteNebenkostenCent: x.kalteNebenkostenCent,
    heizkostenCent: x.heizkostenCent,
    haushaltsstromCent: x.haushaltsstromCent,
    bruttokaltmieteCent: bruttokaltmieteCent(x),
    aufteilungPruefen: x.aufteilungPruefen,
    kautionCent: x.kautionCent,
    freiAb: tag(x.freiAb),
    tiere: x.tiere,
    linkAnschrift: x.linkAnschrift,
    linkZimmer: x.linkZimmer,
    linkFlaeche: x.linkFlaeche,
    einkommensFrage: x.einkommensFrage,
    schwelleCent: x.schwelleCent,
    notiz: x.notiz,
    anfragen: x.anfragen,
    interessentenJeStand: Object.fromEntries(x.staende.map((s) => [s.stand, s.anzahl])),
    naechsteBesichtigung: x.naechsteBesichtigung ? { am: tag(x.naechsteBesichtigung.besichtigungAm), um: x.naechsteBesichtigung.besichtigungUm } : null,
  };
}

export const neuvermietungen: Art = {
  name: "neuvermietungen",
  einzahl: "neuvermietung",
  bezeichnung: "Neuvermietung einer Einheit (Angebot und Zahl der Interessenten)",
  filter: [
    { name: "zustand", typ: "text", beschreibung: "offen (Vorgabe), abgeschlossen oder alle." },
    { name: "wohnobjekt", typ: "id", beschreibung: "Nur Einheiten dieses Wohnobjekts (Id)." },
    { name: "wohnung", typ: "id", beschreibung: "Nur diese Einheit (Id)." },
    { name: "seite", typ: "text", beschreibung: "Seite (1, 2, …) zu je anzahl, offene zuerst; offset hat Vorrang." },
  ],
  blaettern: true,
  aendernFelder: AENDERN,
  hinweisSchreiben: "Ändert nur das Angebot einer offenen Neuvermietung; schon erzeugte Links behalten ihre Werte. Beginnen, Abschließen, Abbrechen und Absagen nur in der Web-Oberfläche. Interessenten: liste_interessenten mit neuvermietung.",
  liste: async (a, f) => {
    const l = await listeNeuvermietungen(a, { ...leseNeuvermietungFilter(f), ...leseSeitenNummerWahl(f) });
    return seiteMitNummer({ ...l, eintraege: l.eintraege.map(neuvermietungAus) }, "Neuvermietungen");
  },
  hole: async (a, id) => ({ ...neuvermietungAus(await holeNeuvermietung(a, id)), zugeordnet: await zugeordnetAus(a, { art: "neuvermietung", id }) }),
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    verlangeBaseVersion(baseVersion);
    const d = Object.fromEntries(Object.entries(pruefeEingabe(AENDERN, eingabe)).map(([k, w]) => (k in CENT ? [CENT[k], typeof w === "number" ? centZuText(w) : null] : [k, w])));
    await mitAussenNamen(() => aendereAngebot(a, id, baseVersion, d), nachAussen(Object.fromEntries(Object.entries(CENT).map(([k, w]) => [w, k]))));
    return neuvermietungAus(await holeNeuvermietung(a, id));
  },
};
