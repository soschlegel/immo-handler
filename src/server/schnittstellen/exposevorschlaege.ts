// Art „exposevorschlaege“ für REST und MCP (Paket „kauf2“): Vorschläge aus einem Verkaufs-Exposé lesen und – als
// Assistent – eintragen. Ein Assistent liest das Exposé selbst (z. B. eine PDF des Nutzers) und legt mit
// create_exposevorschlag die Angaben als Vorschlag am Kaufkandidaten ab (ohne wohnobjektId: neuer Kandidat „Zu
// prüfen“). Übernommen wird nichts: Ein Mensch prüft Feld für Feld und übernimmt in der Web-Oberfläche. Die Liste
// zeigt auch Vorschläge zur Vergleichsmiete (Art VERGLEICHSMIETE, aus einem Mietspiegel); KI-Auswertung nur über REST.

import { z } from "zod";
import { exposeDatenSchema } from "@/lib/kaufrechner/expose-daten";
import { verlangeSchreiben } from "@/server/access/pruefen";
import { holeAuslesevorschlag, legeExposeVorschlagAn, listeAuslesevorschlaege } from "@/server/dienste/auslesevorschlaege";
import type { Art } from "./arten";
import { pruefeEingabe, type Felder } from "./eingabe";
import { alsSeite, leseSeitenWahl } from "./seiten";

const DATEN_BESCHREIBUNG =
  "Angaben aus dem Exposé, nur was dort ausdrücklich steht (nichts raten; Fehlendes weglassen). Geld in Cent, Prozent in Basispunkten (3,57 % = 357), Flächen in m² (zwei Nachkommastellen). " +
  "Felder: bezeichnung, strasse, plz, ort, bundesland (BW, BY, …), art (WOHNUNG|HAUS|STELLPLATZ), baujahr, wohnflaecheQm, grundstuecksflaecheQm, zimmer, lage (Etage), " +
  "kaufpreisCent, provisionBp (Käuferprovision), hausgeldMonatCent, hausgeldNichtUmlagefaehigMonatCent, ruecklageCent, vermietet, kaltmieteMonatCent, stellplatzPreisCent, " +
  "energieausweisArt (BEDARF|VERBRAUCH), energieKennwert (kWh/(m²·a)), energieEffizienzklasse (A+…H), energietraeger, heizungBaujahr, zustand (Stichpunkte), freiAb, " +
  "anbieterName, anbieterFirma, anbieterTelefon, anbieterEmail; fundstellen: je Feld ein wörtliches Zitat (höchstens 120 Zeichen).";

const ANLEGEN_FELDER: Felder = {
  wohnobjektId: z.string().optional().describe("Kaufkandidat (Id); ohne: neuer Kandidat im Status ZU_PRUEFEN mit vorläufigen Angaben."),
  dokumentId: z.string().optional().describe("Dokument mit dem Exposé am selben Kandidaten (Kategorie KAUFEXPOSE), wenn hochgeladen."),
  eigentuemerId: z.string().optional().describe("Nur bei eingeschränktem Zugang mit mehreren Eigentümern: wem der neue Kandidat gehört."),
  daten: exposeDatenSchema.describe(DATEN_BESCHREIBUNG),
};

export const exposevorschlaege: Art = {
  name: "exposevorschlaege",
  einzahl: "exposevorschlag",
  bezeichnung: "Vorschlag aus Exposé oder Mietspiegel",
  filter: [
    { name: "wohnobjekt", typ: "id", beschreibung: "Nur Vorschläge dieses Wohnobjekts (Id)." },
    { name: "offen", typ: "boolean", beschreibung: "true: nur offene, laufende und gescheiterte (nicht übernommen oder verworfen)." },
  ],
  blaettern: true,
  anlegenFelder: ANLEGEN_FELDER,
  liste: async (a, f) => {
    const wahl = leseSeitenWahl(f);
    const l = await listeAuslesevorschlaege(a, { wohnobjektId: f.wohnobjekt as string | undefined, nurOffen: f.offen === true, ...wahl });
    return alsSeite(l.eintraege, l.gesamt, wahl, "Vorschläge");
  },
  hole: (a, id) => holeAuslesevorschlag(a, id),
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    const r = await legeExposeVorschlagAn(a, pruefeEingabe(ANLEGEN_FELDER, eingabe));
    return { ...r.vorschlag, neuerKandidat: r.neuerKandidat, hinweis: "Vorschlag gespeichert. Der Nutzer prüft und übernimmt ihn in der App (Kaufkandidat › Exposé)." };
  },
  hinweisSchreiben: "Der Vorschlag ändert nichts am Kandidaten; ein Mensch prüft und übernimmt ihn in der Web-Oberfläche.",
};
