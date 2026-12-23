// Art „vertragsdokumente“ für REST und MCP (Paket „vertrag“): unterschriebene Exemplare, Nachträge und Anlagen zum
// Mietvertrag. Lesen ab Lese-Key; anlegen und ändern mit Schreib-Key – nur durch Verknüpfen eines schon hochgeladenen
// Dokuments (`dokumentId`; Hochladen über die vorhandenen Dokument-Wege). Lösen, Hochladen im Dialog, die Erinnerung
// abschalten und die Freigabe für Mieter nur in der Web-Oberfläche (die Freigabe fehlt hier ganz).
// Regeln: src/server/dienste/vertragsdokumente.ts und src/lib/mietvertrag/unterschrift.ts.

import { z } from "zod";
import { VERTRAGSDOKUMENT_ARTEN, vertragsZustand } from "@/lib/mietvertrag/unterschrift";
import { EingabeFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import type { Vertragsakte } from "@/server/dienste/vertragsakte";
import {
  aendereVertragsdokument,
  haengeVertragsdokumentAn,
  holeVertragsdokument,
  listeVertragsdokumente,
  type Vertragsdokument,
} from "@/server/dienste/vertragsdokumente";
import type { Art, Filter } from "./arten";
import { ergaenze, pruefeEingabe, type Felder } from "./eingabe";
import { datum, kopf, mitAussenNamen, tag, text, verlangeBaseVersion } from "./gemeinsam";
import { seiteAusDienst } from "./seiten";

export const vertragsdokumentAus = (e: Vertragsdokument) => ({
  ...kopf(e),
  mietverhaeltnisId: e.mietverhaeltnisId,
  mietvertragsentwurfId: e.mietvertragsentwurfId,
  art: e.art,
  bezeichnung: e.bezeichnung,
  dokumentId: e.dokumentId,
  dokumentGeloescht: e.dokumentId === null,
  unterschriebenAm: tag(e.unterschriebenAm),
  vermieterUnterschrieben: e.vermieterUnterschrieben,
  mieterUnterschrieben: e.mieterUnterschrieben,
  vollstaendig: vertragsZustand(null, e).zustand === "unterschrieben",
  gueltigAb: tag(e.gueltigAb),
  notiz: e.notiz,
});

/** Kurzfassung für get_mietverhaeltnis: Zustand je Vertrag, geltender Vertrag. */
export function mietvertragAus(akte: Vertragsakte) {
  const vertrag = (v: Vertragsakte["vertraege"][number]) => ({
    mietvertragsentwurfId: v.id,
    erzeugtAm: v.erzeugtAm?.toISOString() ?? null,
    pdfDokumentId: v.dokumentId,
    zustand: v.zustand,
    dokumentGeloescht: v.dokumentGeloescht,
    erinnerungAus: v.erinnerungAus,
    exemplar: v.exemplar ? vertragsdokumentAus(v.exemplar) : null,
    weitere: v.weitere.map(vertragsdokumentAus),
  });
  return {
    geltend: akte.geltend ? vertragsdokumentAus(akte.geltend) : null,
    erzeugt: akte.vertraege.map(vertrag),
    extern: akte.extern ? vertrag(akte.extern) : null,
    erinnerung: akte.erinnerung ? { art: akte.erinnerung.art, mietvertragsentwurfId: akte.erinnerung.vertragId, stichtag: tag(akte.erinnerung.stichtag), dokumentId: "dokumentId" in akte.erinnerung ? akte.erinnerung.dokumentId : null } : null,
  };
}

const seite = () => z.boolean({ error: "Bitte true oder false angeben." });

const AENDERN_FELDER: Felder = {
  art: z.enum(VERTRAGSDOKUMENT_ARTEN, { error: `Bitte eine Art angeben: ${VERTRAGSDOKUMENT_ARTEN.join(", ")}.` }).optional().describe("VERTRAG (das unterschriebene Exemplar), NACHTRAG, ANLAGE, SONSTIGES. Der Vertrag bleibt Vertrag."),
  bezeichnung: text().describe("Pflicht außer bei VERTRAG, z. B. „Mieterhöhung ab 01.03.2027“."),
  dokumentId: z.string({ error: "Bitte die Id eines hochgeladenen Dokuments angeben." }).optional().describe("Schon hochgeladenes Dokument am Mietverhältnis oder an seiner Einheit (nicht das erzeugte PDF)."),
  unterschriebenAm: datum().describe("Datum der Unterschrift (JJJJ-MM-TT), nicht in der Zukunft."),
  vermieterUnterschrieben: seite().optional().describe("Vermieter hat unterschrieben."),
  mieterUnterschrieben: seite().optional().describe("Mieter hat unterschrieben. Mindestens eine Seite; beide = unterschrieben."),
  gueltigAb: datum().describe("Optional, nur bei Nachtrag, Anlage, Sonstiges."),
  notiz: text().describe("Optional, z. B. „Original liegt im Ordner Mietverträge“."),
};

const ANLEGEN_FELDER: Felder = {
  mietverhaeltnisId: z.string().optional().describe("Mietverhältnis; ohne mietvertragsentwurfId = extern erstellter Vertrag."),
  mietvertragsentwurfId: z.string().optional().describe("Von der App erzeugter Mietvertrag (Id aus get_mietverhaeltnis, mietvertrag.erzeugt)."),
  ...AENDERN_FELDER,
  dokumentId: z.string({ error: "Bitte die Id eines hochgeladenen Dokuments angeben." }).describe("Pflicht: schon hochgeladenes Dokument am Mietverhältnis oder an seiner Einheit."),
  unterschriebenAm: datum().describe("Pflicht: Datum der Unterschrift (JJJJ-MM-TT), nicht in der Zukunft."),
};

function pflicht(f: Filter, name: string, meldung: string): string {
  const w = f[name];
  if (typeof w !== "string" || !w) throw new EingabeFehler({ [name]: meldung }, meldung);
  return w;
}

async function anlegen(a: Akteur, eingabe: unknown) {
  verlangeSchreiben(a);
  const d = pruefeEingabe(ANLEGEN_FELDER, eingabe);
  // Die Seiten stehen außen als Pflicht-Ankreuzung: fehlt eine Angabe, gilt „nicht unterschrieben“ nicht still als „ja“.
  return vertragsdokumentAus(await mitAussenNamen(() => haengeVertragsdokumentAn(a, d)));
}

async function aendern(a: Akteur, id: string, baseVersion: unknown, eingabe: unknown) {
  verlangeSchreiben(a);
  verlangeBaseVersion(baseVersion);
  const d = pruefeEingabe(AENDERN_FELDER, eingabe);
  const gespeichert = vertragsdokumentAus(await holeVertragsdokument(a, id));
  const { dokumentId: _, ...basis } = gespeichert;
  void _;
  const alles = ergaenze(AENDERN_FELDER, basis, d);
  return vertragsdokumentAus(await mitAussenNamen(() => aendereVertragsdokument(a, id, baseVersion, alles)));
}

export const vertragsdokumente: Art = {
  name: "vertragsdokumente",
  einzahl: "vertragsdokument",
  bezeichnung:
    "Unterschriebenes Dokument zum Mietvertrag: das unterschriebene Exemplar (art VERTRAG) eines von der App erzeugten oder extern erstellten Vertrags, Nachträge und Anlagen; mit Datum und Unterzeichnern",
  filter: [{ name: "mietverhaeltnis", typ: "id", beschreibung: "Dokumente dieses Mietverhältnisses (Id), nach Datum der Unterschrift. Pflicht." }],
  anlegenFelder: ANLEGEN_FELDER,
  aendernFelder: AENDERN_FELDER,
  blaettern: true,
  hinweisSchreiben:
    "Verknüpft nur ein schon hochgeladenes Dokument (dokumentId; Hochladen über anfordern_dokument_upload bzw. upload_dokument am Mietverhältnis). Für Mieter freigeben, Verknüpfung lösen und die Erinnerung abschalten nur in der Web-Oberfläche. Ein Nachtrag ändert keine Angaben des Mietverhältnisses (Mieterhöhung: create_mietstufe).",
  liste: (a, f) =>
    seiteAusDienst(f, "Dokumenten zum Mietvertrag", (b) => listeVertragsdokumente(a, pflicht(f, "mietverhaeltnis", "Bitte den Filter mietverhaeltnis angeben (Id)."), b), vertragsdokumentAus),
  hole: async (a, id) => vertragsdokumentAus(await holeVertragsdokument(a, id)),
  anlegen,
  aendern,
};
