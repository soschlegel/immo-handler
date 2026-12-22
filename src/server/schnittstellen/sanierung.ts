// Arten des Pakets „kauf3“ für REST und MCP:
// - „sanierungen“ (Id = Wohnobjekt): Zustand je Bauteil, Schätzung als Spanne, möglicherweise greifende Pflichten lesen;
//   ein Bauteil setzen mit update_sanierung (base_version = Version des Bauteils, 0 = noch ohne Angabe).
// - „unterlagenlisten“ (Id = Wohnobjekt): Unterlagenliste lesen, Status eines Punkts setzen (base_version wie oben).
// - „besichtigungen“ und „unterlagenhinweise“: nur lesen (Aufnahme, Abschluss, Abhaken nur in der Web-Oberfläche).
// - „sanierungsvorschlaege“: ein Assistent trägt einen Zustands-Vorschlag ein (eigene Art statt einer Verallgemeinerung
//   von „exposevorschlaege“: anderes Schema, ein Werkzeug mit klarer Beschreibung statt einer Vereinigung zweier
//   Schemata, die MCP-Clients schlecht darstellen). KI-Anstöße nur über REST-Unterpfade an Dokumenten, nie über MCP.

import { z } from "zod";
import { BAUTEIL_KENNUNGEN } from "@/lib/sanierung/bauteile";
import { ZUSTAENDE } from "@/lib/sanierung/schaetzung";
import { UNTERLAGE_STATUS, UNTERLAGEN } from "@/lib/sanierung/unterlagen";
import { sanierungVorschlagSchema } from "@/lib/sanierung/vorschlag";
import { EingabeFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import { holeAuslesevorschlag, listeAuslesevorschlaege } from "@/server/dienste/auslesevorschlaege";
import { holeBesichtigung, listeBesichtigungen } from "@/server/dienste/besichtigungen";
import { holeSanierung, listeSanierungen, setzeBauteilZustand } from "@/server/dienste/sanierung";
import { legeSanierungsVorschlagAn } from "@/server/dienste/sanierung-vorschlaege";
import { holeUnterlagen, listeUnterlagenlisten, setzeUnterlage } from "@/server/dienste/unterlagen";
import { holeUnterlagenHinweis, listeUnterlagenHinweise } from "@/server/dienste/unterlagen-hinweise";
import type { Art } from "./arten";
import { pruefeEingabe, type Felder } from "./eingabe";
import { alsSeite, leseSeitenWahl } from "./seiten";

function verlangeBase(baseVersion: unknown) {
  if (baseVersion === undefined || baseVersion === null) {
    throw new EingabeFehler({ base_version: "Pflichtfeld: die zuletzt gelesene Version des Bauteils bzw. Punkts (0, wenn noch keine Angabe gespeichert ist)." });
  }
}

const SANIERUNG_FELDER: Felder = {
  bauteil: z.enum(BAUTEIL_KENNUNGEN).describe(`Kennung des Bauteils: ${BAUTEIL_KENNUNGEN.join(", ")}.`),
  zustand: z.enum(ZUSTAENDE).optional().describe("UNBEKANNT, GUT, MITTELFRISTIG (in den nächsten Jahren fällig), FAELLIG (sofort), ERNEUERT."),
  erneuertJahr: z.number().int().nullable().optional().describe("Jahr der letzten Erneuerung."),
  mengeHundertstel: z.number().int().nullable().optional().describe("Menge für die Bezugsgröße in Hundertsteln (1 Stück = 100, 75,5 m² = 7550); null = vorbelegt."),
  eigenerBetragCent: z.number().int().nullable().optional().describe("Eigener Betrag in Cent (ersetzt die Schätzung), z. B. aus einem Angebot."),
  gemeinschaft: z.boolean().nullable().optional().describe("Gemeinschaftseigentum (zahlt die WEG); null = Vorgabe des Bauteils."),
  notiz: z.string().nullable().optional(),
};

export const sanierungen: Art = {
  name: "sanierungen",
  einzahl: "sanierung",
  bezeichnung: "Zustand und Sanierung eines Wohnobjekts (Id = Wohnobjekt)",
  filter: [{ name: "wohnobjekt", typ: "id", beschreibung: "Nur dieses Wohnobjekt (Id)." }],
  blaettern: true,
  aendernFelder: SANIERUNG_FELDER,
  baseVersionAbNull: true,
  liste: async (a, f) => {
    const wahl = leseSeitenWahl(f);
    const l = await listeSanierungen(a, { wohnobjektId: f.wohnobjekt as string | undefined, ...wahl });
    return alsSeite(l.eintraege, l.gesamt, wahl, "Objekte");
  },
  hole: (a, id) => holeSanierung(a, id),
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    await holeSanierung(a, id); // fremdes oder unbekanntes Objekt: 404 vor der Prüfung der Eingabe
    verlangeBase(baseVersion);
    const { bauteil, ...rest } = pruefeEingabe(SANIERUNG_FELDER, eingabe);
    return setzeBauteilZustand(a, id, bauteil, baseVersion, rest);
  },
  hinweisSchreiben:
    "Ändert ein Bauteil: base_version ist die version dieses Bauteils aus get_sanierung (zustaende), 0, wenn es noch keine Angabe hat. Die Schätzung (Kosten aus den Richtwerten) berechnet die App; nur eintragen, was der Nutzer weiß oder belegt ist.",
};

const UNTERLAGE_FELDER: Felder = {
  schluessel: z.enum(UNTERLAGEN.map((u) => u.schluessel) as [string, ...string[]]).describe(`Punkt der Liste: ${UNTERLAGEN.map((u) => u.schluessel).join(", ")}.`),
  status: z.enum(UNTERLAGE_STATUS).optional().describe("OFFEN, ANGEFORDERT, LIEGT_VOR, NICHT_NOETIG."),
  dokumentId: z.string().nullable().optional().describe("Dokument am Objekt bzw. an einer seiner Einheiten."),
  notiz: z.string().nullable().optional(),
};

export const unterlagenlisten: Art = {
  name: "unterlagenlisten",
  einzahl: "unterlagenliste",
  bezeichnung: "Unterlagenliste eines Kaufkandidaten (Id = Wohnobjekt)",
  filter: [],
  blaettern: true,
  aendernFelder: UNTERLAGE_FELDER,
  baseVersionAbNull: true,
  liste: async (a, f) => {
    const wahl = leseSeitenWahl(f);
    const l = await listeUnterlagenlisten(a, wahl);
    return alsSeite(l.eintraege, l.gesamt, wahl, "Kandidaten");
  },
  hole: (a, id) => holeUnterlagen(a, id),
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    await holeUnterlagen(a, id); // fremdes oder unbekanntes Objekt: 404 vor der Prüfung der Eingabe
    verlangeBase(baseVersion);
    return setzeUnterlage(a, id, baseVersion, pruefeEingabe(UNTERLAGE_FELDER, eingabe));
  },
  hinweisSchreiben: "Setzt einen Punkt: base_version ist die version dieses Punkts aus get_unterlagenliste (0 ohne gespeicherte Angabe).",
};

export const besichtigungen: Art = {
  name: "besichtigungen",
  einzahl: "besichtigung",
  bezeichnung: "Besichtigung eines Kaufkandidaten (nur lesen)",
  filter: [{ name: "wohnobjekt", typ: "id", beschreibung: "Nur Besichtigungen dieses Wohnobjekts (Id)." }],
  blaettern: true,
  liste: async (a, f) => {
    const wahl = leseSeitenWahl(f);
    const l = await listeBesichtigungen(a, { wohnobjektId: f.wohnobjekt as string | undefined, ...wahl });
    return alsSeite(l.eintraege, l.gesamt, wahl, "Besichtigungen");
  },
  hole: (a, id) => holeBesichtigung(a, id),
};

export const unterlagenhinweise: Art = {
  name: "unterlagenhinweise",
  einzahl: "unterlagenhinweis",
  bezeichnung: "Hinweis aus den Unterlagen (WEG-Protokolle u. a., nur lesen)",
  filter: [{ name: "wohnobjekt", typ: "id", beschreibung: "Nur Hinweise dieses Wohnobjekts (Id)." }],
  blaettern: true,
  liste: async (a, f) => {
    const wahl = leseSeitenWahl(f);
    const l = await listeUnterlagenHinweise(a, { wohnobjektId: f.wohnobjekt as string | undefined, ...wahl });
    return alsSeite(l.eintraege, l.gesamt, wahl, "Hinweise");
  },
  hole: (a, id) => holeUnterlagenHinweis(a, id),
};

const VORSCHLAG_FELDER: Felder = {
  wohnobjektId: z.string().describe("Wohnobjekt (Kandidat oder Bestand)."),
  dokumentId: z.string().optional().describe("Dokument, aus dem der Vorschlag stammt (Exposé oder Foto am Objekt bzw. einer Einheit)."),
  daten: sanierungVorschlagSchema.describe(
    `bauteile: je Bauteil { bauteil (${BAUTEIL_KENNUNGEN.join(", ")}), zustand (GUT, MITTELFRISTIG, FAELLIG, ERNEUERT), erneuertJahr (oder null), begruendung, fundstelle (wörtliches Zitat bzw. „auf dem Foto zu sehen: …“), sicherheit (NIEDRIG, MITTEL, HOCH) }; hinweis. Nur, was belegt ist – nichts raten, keine Kosten.`,
  ),
};

export const sanierungsvorschlaege: Art = {
  name: "sanierungsvorschlaege",
  einzahl: "sanierungsvorschlag",
  bezeichnung: "Vorschlag zum Zustand der Bauteile",
  filter: [
    { name: "wohnobjekt", typ: "id", beschreibung: "Nur Vorschläge dieses Wohnobjekts (Id)." },
    { name: "offen", typ: "boolean", beschreibung: "true: nur offene, laufende und gescheiterte." },
  ],
  blaettern: true,
  anlegenFelder: VORSCHLAG_FELDER,
  liste: async (a, f) => {
    const wahl = leseSeitenWahl(f);
    const l = await listeAuslesevorschlaege(a, { wohnobjektId: f.wohnobjekt as string | undefined, nurOffen: f.offen === true, art: "SANIERUNG", ...wahl });
    return alsSeite(l.eintraege, l.gesamt, wahl, "Vorschläge");
  },
  hole: async (a, id) => {
    const v = await holeAuslesevorschlag(a, id);
    if (v.art !== "SANIERUNG") throw new EingabeFehler({ id: "Das ist kein Vorschlag zum Zustand der Bauteile (siehe get_exposevorschlag)." });
    return v;
  },
  anlegen: async (a, eingabe) => {
    verlangeSchreiben(a);
    const v = await legeSanierungsVorschlagAn(a, pruefeEingabe(VORSCHLAG_FELDER, eingabe));
    return { ...v, hinweis: "Vorschlag gespeichert. Der Nutzer prüft und übernimmt ihn in der App (Objekt › Zustand)." };
  },
  hinweisSchreiben: "Der Vorschlag ändert nichts am Objekt; ein Mensch prüft je Bauteil und übernimmt in der Web-Oberfläche.",
};
