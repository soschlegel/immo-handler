// Art „kuendigungen“ für REST und MCP (Paket „kuendigung“) und die Fristprüfung ohne Speichern. Nur Eingabe und Ausgabe; die
// Regeln stehen in src/server/dienste/kuendigungen.ts und src/lib/kuendigung/.
//
// - erfassen, lesen, ändern (nur solange nicht bestätigt) mit Schreib-Key, Frist prüfen mit jedem Key;
// - bestätigen und zurücknehmen (ändert das Mietende), das Schreiben an die Mieter, Löschen, die Aufgaben zum Auszug und der
//   Aufhebungsvertrag samt Unterschriften gibt es nur in der Web-Oberfläche. Ein Kündigungsschreiben erzeugt die App nie.

import { z } from "zod";
import { KUENDIGUNG_ARTEN, KUENDIGUNG_FORMEN, KUENDIGUNG_VON } from "@/lib/kuendigung/regeln";
import { EingabeFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { aendereKuendigung, holeKuendigung, legeKuendigungAn, listeKuendigungen, pruefeKuendigungsfrist, type KuendigungAnsicht } from "@/server/dienste/kuendigungen";
import type { Art } from "./arten";
import { zugeordnetAus } from "./vorgang";
import { ergaenze, pruefeEingabe, type Felder } from "./eingabe";
import { datum, kopf, mitAussenNamen, tag, text, verlangeBaseVersion } from "./gemeinsam";
import { seiteAusDienst } from "./seiten";

const von = z.enum(KUENDIGUNG_VON, { error: `Bitte angeben, wer gekündigt hat: ${KUENDIGUNG_VON.join(", ")}.` });
const art = z.enum(KUENDIGUNG_ARTEN, { error: `Bitte eine Art angeben: ${KUENDIGUNG_ARTEN.join(", ")}.` });

const FRIST_FELDER: Felder = {
  von: von.describe("Wer kündigt: MIETER oder VERMIETER."),
  art: art.optional().describe("ORDENTLICH (Vorgabe), AUSSERORDENTLICH (fristlos) oder SONDERKUENDIGUNG; nur für ORDENTLICH rechnet die App ein Ende."),
  zugangAm: datum().describe("Tag, an dem die Kündigung zugegangen ist bzw. zugehen würde (JJJJ-MM-TT). Maßgeblich für die Frist."),
  gekuendigtZum: datum().describe("Vom Kündigenden genannter Tag, optional."),
  ueberlassenAm: datum().describe("Nur VERMIETER: Tag der Überlassung, wenn er vom Mietbeginn abweicht."),
};

const AENDERN_FELDER: Felder = {
  ...FRIST_FELDER,
  von: von.optional().describe("MIETER oder VERMIETER."),
  zugangAm: datum().describe("Tag des Zugangs (JJJJ-MM-TT), nicht in der Zukunft."),
  form: z.enum(KUENDIGUNG_FORMEN, { error: `Bitte eine Form angeben: ${KUENDIGUNG_FORMEN.join(", ")}.` }).optional().describe("SCHRIFT (Brief mit Unterschrift), E_MAIL, MUENDLICH, ANDERE. Etwas anderes als SCHRIFT ergibt nur einen Hinweis (§ 568 BGB)."),
  grund: text().describe("Grund, soweit angegeben (Freitext)."),
  datumSchreiben: datum().describe("Datum auf dem Schreiben."),
  festgelegtesEnde: datum().describe("Festgelegtes Mietende; null = das berechnete gilt. Weicht es ab, ist abweichungBegruendung Pflicht."),
  abweichungBegruendung: text().describe("Warum das festgelegte Ende vom berechneten abweicht, z. B. „Einigung vom 05.03.2027“."),
  notiz: text(),
  dokumentId: text().describe("Schon hochgeladenes Kündigungsschreiben am Mietverhältnis oder an seiner Einheit; null = keins."),
};

const ANLEGEN_FELDER: Felder = {
  mietverhaeltnisId: z.string({ error: "Bitte die Id des Mietverhältnisses angeben." }),
  ...AENDERN_FELDER,
  von: FRIST_FELDER.von,
  art: art.describe("ORDENTLICH, AUSSERORDENTLICH (fristlos) oder SONDERKUENDIGUNG."),
  form: z.enum(KUENDIGUNG_FORMEN, { error: `Bitte eine Form angeben: ${KUENDIGUNG_FORMEN.join(", ")}.` }).describe("SCHRIFT (Brief mit Unterschrift), E_MAIL, MUENDLICH, ANDERE."),
};

const kuendigungAus = (k: KuendigungAnsicht) => ({
  ...kopf(k),
  mietverhaeltnisId: k.mietverhaeltnisId,
  status: k.status,
  von: k.von,
  art: k.art,
  form: k.form,
  grund: k.grund,
  datumSchreiben: tag(k.datumSchreiben),
  zugangAm: tag(k.zugangAm),
  gekuendigtZum: tag(k.gekuendigtZum),
  ueberlassenAm: tag(k.ueberlassenAm),
  berechnetesEnde: tag(k.berechnetesEnde),
  festgelegtesEnde: tag(k.festgelegtesEnde),
  abweichungBegruendung: k.abweichungBegruendung,
  mietende: tag(k.mietende),
  bestimmtMietende: k.bestimmtMietende,
  rechenweg: k.rechenweg,
  vorschrift: k.vorschrift,
  hinweise: [...k.hinweise, ...(k.bestaetigungHinweis ? [k.bestaetigungHinweis.text] : [])],
  bestaetigtAm: tag(k.bestaetigtAm),
  zurueckgenommenAm: tag(k.zurueckgenommenAm),
  dokumentId: k.dokumentId,
  bestaetigungDokumentId: k.bestaetigungDokumentId,
  bestaetigungEnde: tag(k.bestaetigungEnde),
  bestaetigungUeberholt: k.bestaetigungHinweis?.ueberholt ?? false,
  notiz: k.notiz,
});

export const FRIST_BESCHREIBUNG =
  "Rechnet das Mietende einer Kündigung, ohne etwas zu speichern: berechnetesEnde, Rechenweg in Worten, Vorschrift und Hinweise (dritter Werktag, Frist, vereinbarte kürzere Frist des Mieters, Kündigungsausschluss). Keine Rechtsberatung und keine Aussage, ob eine Kündigung wirksam ist – so auch weitergeben. Landesfeiertage kennt die App nicht.";
export const FRIST_WERKZEUG_FELDER = FRIST_FELDER;

/** REST GET /api/v1/mietverhaeltnisse/{id}/kuendigungsfrist und MCP pruefe_kuendigungsfrist. */
export async function kuendigungsfristAussen(a: Akteur, mietverhaeltnisId: string, eingabe: Record<string, unknown>) {
  const leer = Object.fromEntries(Object.entries(eingabe).filter(([, w]) => w !== undefined));
  const r = await pruefeKuendigungsfrist(a, mietverhaeltnisId, pruefeEingabeNachOrt(leer));
  return {
    mietverhaeltnisId,
    von: r.von,
    art: r.art,
    zugangAm: tag(r.zugangAm),
    gekuendigtZum: tag(r.gekuendigtZum),
    berechnetesEnde: tag(r.berechnetesEnde),
    fristMonate: r.fristMonate,
    rechenweg: r.rechenweg,
    vorschrift: r.vorschrift,
    hinweise: r.hinweise,
  };
}

/** Unbekannte Parameter ablehnen; fehlende Pflichtangaben meldet der Dienst erst nach der Prüfung des Orts (404 vor 400). */
function pruefeEingabeNachOrt(eingabe: Record<string, unknown>): Record<string, unknown> {
  const fremd = Object.keys(eingabe).find((k) => !(k in FRIST_FELDER));
  if (fremd) throw new EingabeFehler({ [fremd]: `Dieses Feld gibt es hier nicht. Möglich: ${Object.keys(FRIST_FELDER).join(", ")}.` });
  return eingabe;
}

export const kuendigungen: Art = {
  name: "kuendigungen",
  einzahl: "kuendigung",
  bezeichnung: "Kündigung eines Mietverhältnisses (erfasst, bestätigt oder zurückgenommen) mit Zugang, berechnetem und festgelegtem Mietende und Rechenweg",
  filter: [{ name: "mietverhaeltnis", typ: "id", beschreibung: "Kündigungen dieses Mietverhältnisses (Id), neueste zuerst. Pflicht." }],
  anlegenFelder: ANLEGEN_FELDER,
  aendernFelder: AENDERN_FELDER,
  blaettern: true,
  hinweisSchreiben:
    "Erfasst nur, was eingegangen bzw. ausgesprochen ist; das Mietende ändert sich dadurch nicht. Bestätigen (setzt das Mietende), zurücknehmen, löschen und das Schreiben an die Mieter nur in der Web-Oberfläche. Höchstens eine nicht zurückgenommene je Seite (von) und Mietverhältnis; haben beide Seiten gekündigt, gilt nach dem Bestätigen das frühere Ende. mietende ist das Ende laut dieser Kündigung, bestimmtMietende sagt, ob es am Mietverhältnis gilt; bestaetigungUeberholt sagt, dass das Schreiben an die Mieter ein anderes Ende nennt (bestaetigungEnde) als das geltende; nach dem Bestätigen sind nur notiz und dokumentId änderbar. Ein Kündigungsschreiben erzeugt die App nicht.",
  liste: (a, f) => {
    const meldung = "Bitte den Filter mietverhaeltnis angeben (Id).";
    const id = f.mietverhaeltnis;
    if (typeof id !== "string" || !id) throw new EingabeFehler({ mietverhaeltnis: meldung }, meldung);
    return seiteAusDienst(f, "Kündigungen", (b) => listeKuendigungen(a, id, b), kuendigungAus);
  },
  hole: async (a, id) => ({ ...kuendigungAus(await holeKuendigung(a, id)), zugeordnet: await zugeordnetAus(a, { art: "kuendigung", id }) }),
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    const { mietverhaeltnisId, ...daten } = pruefeEingabe(ANLEGEN_FELDER, eingabe);
    return kuendigungAus(await mitAussenNamen(() => legeKuendigungAn(a, mietverhaeltnisId as string, daten)));
  },
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    verlangeBaseVersion(baseVersion);
    const daten = pruefeEingabe(AENDERN_FELDER, eingabe);
    const alles = ergaenze(AENDERN_FELDER, kuendigungAus(await holeKuendigung(a, id)), daten);
    // Das Dokument bleibt, wenn es nicht genannt ist (kein erneutes Prüfen des gespeicherten).
    if (daten.dokumentId === undefined) delete alles.dokumentId;
    return kuendigungAus(await mitAussenNamen(() => aendereKuendigung(a, id, baseVersion, alles)));
  },
};
