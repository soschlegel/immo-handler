// Art „eingang“ für REST und MCP (Paket „MCP-Upload“): der persönliche Eingang der Person, der der Key gehört.
// Nur mit Schreib-Key (MCP zeigt die Werkzeuge sonst nicht). Lesen mit Textauszug (abschnittsweise), Ablegen per
// REST (multipart, Feld „datei“), Zuordnen über den Unterpfad „zuordnen“ (REST) bzw. `ordne_eingang_zu` (MCP).
// Verwerfen und die Datei selbst bleiben der Web-Oberfläche vorbehalten.

import { textLesbar } from "@/lib/eingang";
import { hatOrtAngabe } from "@/lib/dokument-ort";
import { EingabeFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import type { Akteur } from "@/server/access/regeln";
import { holeEingang, listeEingang } from "@/server/dienste/eingang";
import { ordneEingangZu } from "@/server/dienste/eingang-zuordnen";
import { vorgangVonEintrag } from "@/server/dienste/vorgaenge";
import { alsEineDatei } from "@/server/dienste/fotos-dokument";
import { legeHochgeladeneDateiAb } from "@/server/dienste/upload-adressen";
import type { Art } from "./arten";
import { formularZuDokumentEingabe, leseUploadFormular } from "./dokument-upload";
import { ZIEL_FELDER } from "./dokument-ziel";
import { dokumentDetailAus, TEXT_STANDARD, textAusschnitt, textOptionen } from "./dokumente";
import { pruefeEingabe } from "./eingabe";
import { jsonAntwort } from "./json-antwort";
import { leseJsonRumpf } from "./json-rumpf";
import { seiteAusDienst } from "./seiten";
import { mitAussenNamen } from "./gemeinsam";

interface EingangRoh {
  id: string;
  dateiname: string;
  mimeTyp: string;
  groesse: number;
  titel: string | null;
  text: string | null;
  erstelltAm: Date;
}

export function eingangAus(e: EingangRoh) {
  return {
    id: e.id,
    erstelltAm: e.erstelltAm.toISOString(),
    dateiname: e.dateiname,
    mimeTyp: e.mimeTyp,
    groesse: e.groesse,
    titel: e.titel,
    /** Beim Teilen mitgeschickter Text (nicht der Inhalt der Datei). */
    mitgeschickterText: e.text,
    /** true: get_eingang mit text=true liefert den Text der Datei (PDF, Text); Bilder haben keinen. */
    textLesbar: textLesbar(e.mimeTyp),
  };
}

/** Ordnet einen Eintrag zu (Ziel und Metadaten wie beim Upload, ohne Freigabe für Mieter) und liefert das Dokument. */
export async function eingangZuordnen(akteur: Akteur, id: string, eingabe: unknown) {
  verlangeSchreiben(akteur);
  const daten = pruefeEingabe(ZIEL_FELDER, eingabe);
  const dok = await mitAussenNamen(() => ordneEingangZu(akteur, id, daten));
  return dokumentDetailAus({ ...dok, kiFehler: null, zuVorgang: await vorgangVonEintrag(akteur, dok) });
}

const MAX_JSON = 100_000;

async function leseJsonObjekt(request: Request): Promise<unknown> {
  return leseJsonRumpf(request, MAX_JSON);
}

export const eingang: Art = {
  name: "eingang",
  einzahl: "eingang",
  bezeichnung: "Eingang",
  nurSchreiben: true,
  filter: [],
  holeOptionen: [
    { name: "text", typ: "boolean", beschreibung: "true: den Text der Datei mitliefern (PDF, Text; abschnittsweise)." },
    { name: "textAb", typ: "zahl", beschreibung: "Text ab diesem Zeichen (Standard 0; Fortsetzung steht in textNaechsterAb)." },
    { name: "textLaenge", typ: "zahl", beschreibung: `Höchstens so viele Zeichen Text (Standard ${TEXT_STANDARD}).` },
  ],
  blaettern: true,
  liste: (a, f) => seiteAusDienst(f, "Einträgen im Eingang", (b) => listeEingang(a, b), eingangAus),
  hole: async (a, id, o) => {
    const t = textOptionen(o);
    const e = await holeEingang(a, id, t.text === true);
    return {
      ...eingangAus(e),
      ...(t.text
        ? { textLaenge: e.auszug?.length ?? 0, ...textAusschnitt(e.auszug, t.textAb, t.textLaenge), textFehler: e.auszugFehler }
        : {}),
    };
  },
  // REST: POST /api/v1/eingang (multipart, Feld „datei“, optional „titel“). Mit Ziel → POST /api/v1/dokumente.
  anlegenAusAnfrage: async (a, request) => {
    verlangeSchreiben(a);
    const { eingabe, dateien } = formularZuDokumentEingabe(await leseUploadFormular(request));
    if (hatOrtAngabe(eingabe)) {
      const meldung = "Mit Ziel bitte POST /api/v1/dokumente verwenden; hier landet die Datei im Eingang.";
      throw new EingabeFehler({ ort: meldung }, meldung);
    }
    const datei = await alsEineDatei(a, dateien, { titel: eingabe.titel });
    if (!datei) throw new EingabeFehler({ datei: "Die Datei ist leer." });
    const r = await mitAussenNamen(() => legeHochgeladeneDateiAb(a, eingabe, datei));
    if (r.ziel !== "eingang") throw new Error("Unerwartetes Ziel.");
    return eingangAus(r.eingang);
  },
  unterpfade: {
    zuordnen: {
      POST: async (a, id, request) => {
        verlangeSchreiben(a);
        const dok = await eingangZuordnen(a, id, await leseJsonObjekt(request));
        return jsonAntwort(dok, 201, { Location: `/api/v1/dokumente/${dok.id}` });
      },
    },
  },
};
