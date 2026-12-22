// Art „dokumente“ für REST und MCP: lesen (mit ausgelesenem Text auf Wunsch, abschnittsweise), Metadaten ändern
// und umhängen. Nur REST: Upload (multipart/form-data), Datei herunterladen, Texterkennung und KI-Auswertung anstoßen (Abweichung in
// AGENTS.md: KI per REST erlaubt, per MCP gesperrt). Die Texterkennung für ein Dokument stößt MCP über das eigene Werkzeug
// `starte_texterkennung` an (mcp/texterkennung-werkzeug.ts). Kein Löschen. Fachregeln prüft der Dienst `dokumente`.

import { z } from "zod";
import { ABRECHNUNGS_ROLLEN } from "@/lib/abrechnungs-rolle";
import { datumZuEingabe } from "@/lib/datum";
import { ORT_ARTEN } from "@/lib/dokument-ort";
import { HINWEIS_GRUNDLAGE_TEXTERKENNUNG, type KiGrundlage } from "@/lib/ki-grundlage";
import { HINWEIS_TEXTERKENNUNG, seitenText } from "@/lib/texterkennung";
import { EingabeFehler, ZugriffsFehler } from "@/server/access/fehler";
import { verlangeSchreiben } from "@/server/access/pruefen";
import { KATEGORIEN } from "@/server/dienste/dokument-schemata";
import {
  aendereDokument,
  holeDokument,
  holeDokumentAngaben,
  KiNichtEingerichtetFehler,
  ladeDokumentDatei,
  legeDokumentAn,
  listeDokumenteGefiltert,
  sendeDokumentAnKi,
  type DokumentFilter,
} from "@/server/dienste/dokumente";
import { starteExposeAuslesen, starteVergleichsmieteVorschlag } from "@/server/dienste/auslesevorschlaege";
import { starteSanierungsVorschlag, starteWegPruefung } from "@/server/dienste/sanierung-vorschlaege";
import { starteTexterkennung, TexterkennungNichtVerfuegbarFehler } from "@/server/dienste/texterkennung";
import { dateiAntwort } from "@/server/dokument-antwort";
import type { Art, Filter } from "./arten";
import { formularZuDokumentEingabe, leseUploadFormular } from "./dokument-upload";
import { ergaenze, feldnamenNachAussen, pruefeEingabe, type Felder } from "./eingabe";
import { jsonAntwort } from "./json-antwort";
import { alsSeite, leseSeitenWahl } from "./seiten";

/** Text je Abruf: Standard und Höchstwert (Zeichen). */
export const TEXT_STANDARD = 50_000;
export const TEXT_MAX = 1_000_000;

// ---------------------------------------------------------------------------
// Ausgabe
// ---------------------------------------------------------------------------

interface DokumentRoh {
  id: string;
  version: number;
  erstelltAm: Date;
  geaendertAm: Date;
  titel: string;
  kategorie: string;
  datum: Date | null;
  dateiname: string;
  mimeTyp: string;
  groesse: number;
  kiStatus: string;
  textQuelle: string | null;
  ocrStatus: string;
  fuerMieter: boolean;
  abrechnungsRolle: string | null;
  wohnobjektId: string | null;
  wohnungId: string | null;
  mietverhaeltnisId: string | null;
  abrechnungId: string | null;
  emailId: string | null;
}

interface DokumentDetailRoh extends DokumentRoh {
  notiz: string | null;
  text: string | null;
  kiZusammenfassung: string | null;
  kiAuswerter: string | null;
  kiFehler: string | null;
  /** fehlt bei Ergebnissen, die ohne diese Spalte geladen wurden (z. B. direkt nach dem Hochladen) */
  kiGrundlage?: KiGrundlage | null;
  ocrSeiten: number | null;
  ocrSeitenGesamt: number | null;
  ocrFehler: string | null;
  ocrAm: Date | null;
}

export function dokumentListeAus(d: DokumentRoh) {
  return {
    id: d.id,
    version: d.version,
    erstelltAm: d.erstelltAm.toISOString(),
    geaendertAm: d.geaendertAm.toISOString(),
    titel: d.titel,
    kategorie: d.kategorie,
    datum: d.datum ? datumZuEingabe(d.datum) : null,
    dateiname: d.dateiname,
    mimeTyp: d.mimeTyp,
    groesse: d.groesse,
    wohnobjektId: d.wohnobjektId,
    wohnungId: d.wohnungId,
    mietverhaeltnisId: d.mietverhaeltnisId,
    abrechnungId: d.abrechnungId,
    emailId: d.emailId,
    fuerMieter: d.fuerMieter,
    abrechnungsRolle: d.abrechnungsRolle,
    kiStatus: d.kiStatus,
    // Herkunft des Texts: AUSZUG (Textebene) oder TEXTERKENNUNG (OCR, fehleranfällig); null ohne Text.
    textQuelle: d.textQuelle,
    ocrStatus: d.ocrStatus,
  };
}

/** Ausschnitt des ausgelesenen Texts ab Zeichen `ab` mit höchstens `laenge` Zeichen; `textNaechsterAb` = Fortsetzung. */
export function textAusschnitt(text: string | null, ab = 0, laenge = TEXT_STANDARD) {
  const gesamt = text?.length ?? 0;
  const start = Math.min(Math.max(0, ab), gesamt);
  const ende = Math.min(gesamt, start + Math.max(1, laenge));
  return {
    text: text === null ? null : text.slice(start, ende),
    textAb: start,
    textNaechsterAb: ende < gesamt ? ende : null,
  };
}

export interface TextOptionen {
  text?: boolean;
  textAb?: number;
  textLaenge?: number;
}

export function dokumentDetailAus(d: DokumentDetailRoh, o: TextOptionen = {}) {
  return {
    ...dokumentListeAus(d),
    notiz: d.notiz,
    kiZusammenfassung: d.kiZusammenfassung,
    kiAuswerter: d.kiAuswerter,
    kiFehler: d.kiFehler,
    kiGrundlage: d.kiGrundlage ?? null,
    ...(d.kiGrundlage === "TEXTERKENNUNG" ? { kiHinweis: HINWEIS_GRUNDLAGE_TEXTERKENNUNG } : {}),
    textLaenge: d.text?.length ?? 0,
    ...(d.textQuelle === "TEXTERKENNUNG" ? { textHinweis: HINWEIS_TEXTERKENNUNG } : {}),
    texterkennung: {
      status: d.ocrStatus,
      seiten: d.ocrSeiten,
      seitenGesamt: d.ocrSeitenGesamt,
      hinweis: seitenText(d.ocrSeiten, d.ocrSeitenGesamt),
      fehler: d.ocrFehler,
      am: d.ocrAm?.toISOString() ?? null,
    },
    ...(o.text ? textAusschnitt(d.text, o.textAb, o.textLaenge) : {}),
  };
}

// ---------------------------------------------------------------------------
// Eingabe
// ---------------------------------------------------------------------------

const text = () => z.string({ error: "Bitte einen Text oder null angeben." }).nullable().optional();

/** Metadaten, die beim Ändern aus dem gespeicherten Stand ergänzt werden. */
const META_FELDER: Felder = {
  titel: text(),
  kategorie: z.enum(KATEGORIEN, { error: `Bitte eine Kategorie angeben: ${KATEGORIEN.join(", ")}.` }).nullable().optional(),
  datum: z
    .string({ error: "Bitte ein Datum als JJJJ-MM-TT angeben." })
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Bitte ein Datum als JJJJ-MM-TT angeben.")
    .nullable()
    .optional(),
  notiz: text(),
};

const ORT_BESCHREIBUNG = "Umhängen: genau einer von wohnobjektId, wohnungId, mietverhaeltnisId, abrechnungId.";

/**
 * Felder beim Ändern über REST und MCP. Ohne `fuerMieter`: Die Freigabe für Mieter ändert nur ein Mensch in der
 * Web-Oberfläche (Entscheidung des Eigentümers, 0.2.23); das Feld ist hier unbekannt (400), lesen bleibt.
 */
export const DOKUMENT_AENDERN_FELDER: Felder = {
  ...META_FELDER,
  abrechnungsRolle: z
    .enum(ABRECHNUNGS_ROLLEN, { error: `Bitte eine Rolle angeben: ${ABRECHNUNGS_ROLLEN.join(", ")}.` })
    .nullable()
    .optional()
    .describe("Rolle in der Abrechnung (nur an Dokumenten einer Abrechnung); null = keine."),
  wohnobjektId: text().describe(ORT_BESCHREIBUNG),
  wohnungId: text().describe(ORT_BESCHREIBUNG),
  mietverhaeltnisId: text().describe(ORT_BESCHREIBUNG),
  abrechnungId: text().describe(ORT_BESCHREIBUNG),
};

const MELDUNG_ORT_FILTER = "Höchstens einer der Filter wohnobjekt, wohnung, mietverhaeltnis, abrechnung.";

/** Datum „JJJJ-MM-TT“ aus einem Filter; Ungültiges → EingabeFehler. */
export function datumAusFilter(f: Filter, name: string): Date | null {
  const w = f[name];
  if (w === undefined) return null;
  const d = typeof w === "string" && /^\d{4}-\d{2}-\d{2}$/.test(w) ? new Date(`${w}T00:00:00Z`) : null;
  if (!d || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== w) {
    throw new EingabeFehler({ [name]: "Bitte ein Datum als JJJJ-MM-TT angeben." }, "Bitte ein Datum als JJJJ-MM-TT angeben.");
  }
  return d;
}

function filterAus(f: Filter): DokumentFilter {
  const orte = ORT_ARTEN.filter((a) => typeof f[a] === "string");
  if (orte.length > 1) throw new EingabeFehler({ [orte[1]]: MELDUNG_ORT_FILTER }, MELDUNG_ORT_FILTER);
  const kategorie = f.kategorie as string | undefined;
  if (kategorie !== undefined && !(KATEGORIEN as readonly string[]).includes(kategorie)) {
    throw new EingabeFehler({ kategorie: `Eine von ${KATEGORIEN.join(", ")}.` }, `Eine von ${KATEGORIEN.join(", ")}.`);
  }
  return {
    ort: orte[0] ? { art: orte[0], id: f[orte[0]] as string } : null,
    kategorie: kategorie as (typeof KATEGORIEN)[number] | undefined,
    mitUntergeordneten: f.mitUntergeordneten === true,
    von: datumAusFilter(f, "von"),
    bis: datumAusFilter(f, "bis"),
    ohneText: typeof f.ohneText === "boolean" ? f.ohneText : undefined,
    ausEmail: typeof f.ausEmail === "boolean" ? f.ausEmail : undefined,
    suche: typeof f.suche === "string" ? f.suche : undefined,
  };
}

async function mitAussenNamen<T>(f: () => Promise<T>): Promise<T> {
  try {
    return await f();
  } catch (fehler) {
    throw feldnamenNachAussen(fehler);
  }
}

export function textOptionen(o: Filter | undefined): TextOptionen {
  const zahl = (w: unknown, standard: number, max: number) => (typeof w === "number" ? Math.min(w, max) : standard);
  return { text: o?.text === true, textAb: zahl(o?.textAb, 0, Number.MAX_SAFE_INTEGER), textLaenge: zahl(o?.textLaenge, TEXT_STANDARD, TEXT_MAX) };
}

// ---------------------------------------------------------------------------
// Art
// ---------------------------------------------------------------------------

export const dokumente: Art = {
  name: "dokumente",
  einzahl: "dokument",
  bezeichnung: "Dokument",
  filter: [
    { name: "wohnobjekt", typ: "id", beschreibung: "Nur Dokumente direkt an diesem Wohnobjekt (Id)." },
    { name: "wohnung", typ: "id", beschreibung: "Nur Dokumente direkt an dieser Wohnung (Id)." },
    { name: "mietverhaeltnis", typ: "id", beschreibung: "Nur Dokumente dieses Mietverhältnisses (Id)." },
    { name: "abrechnung", typ: "id", beschreibung: "Nur Dokumente dieser Abrechnung (Id)." },
    { name: "kategorie", typ: "text", beschreibung: `Eine von ${KATEGORIEN.join(", ")}.` },
    {
      name: "mitUntergeordneten",
      typ: "boolean",
      beschreibung: "true: bei wohnobjekt, wohnung oder mietverhaeltnis auch Dokumente der Wohnungen, Mietverhältnisse und Abrechnungen darunter.",
    },
    { name: "von", typ: "text", beschreibung: "Nur Dokumente mit Datum ab diesem Tag (JJJJ-MM-TT)." },
    { name: "bis", typ: "text", beschreibung: "Nur Dokumente mit Datum bis zu diesem Tag (JJJJ-MM-TT)." },
    { name: "ohneText", typ: "boolean", beschreibung: "true: nur Dokumente ohne ausgelesenen Text (z. B. Scans, Fotos); false: nur mit Text." },
    { name: "ausEmail", typ: "boolean", beschreibung: "true: nur Anhänge aus E-Mails; false: nur andere." },
    { name: "suche", typ: "text", beschreibung: "Teil von Titel oder Dateiname (Groß-/Kleinschreibung egal). Für den Inhalt das Werkzeug suche nutzen." },
  ],
  blaettern: true,
  holeOptionen: [
    { name: "text", typ: "boolean", beschreibung: "true: den ausgelesenen Text mitliefern (abschnittsweise)." },
    { name: "textAb", typ: "zahl", beschreibung: "Text ab diesem Zeichen (Standard 0; Fortsetzung steht in textNaechsterAb)." },
    { name: "textLaenge", typ: "zahl", beschreibung: `Höchstens so viele Zeichen Text (Standard ${TEXT_STANDARD}).` },
  ],
  aendernFelder: DOKUMENT_AENDERN_FELDER,
  // Neueste zuerst, eine Seite (höchstens 200) mit Gesamtzahl, ohne Text.
  liste: async (a, f) => {
    const wahl = leseSeitenWahl(f);
    const l = await listeDokumenteGefiltert(a, { ...filterAus(f), ...wahl });
    return alsSeite(l.eintraege.map(dokumentListeAus), l.gesamt, wahl, "Dokumenten");
  },
  hole: async (a, id, o) => dokumentDetailAus(await holeDokument(a, id), textOptionen(o)),
  anlegenAusAnfrage: async (a, request) => {
    verlangeSchreiben(a); // vor dem Lesen des Rumpfs
    const { eingabe, datei } = await formularZuDokumentEingabe(await leseUploadFormular(request));
    const neu = await mitAussenNamen(() => legeDokumentAn(a, eingabe, datei));
    return dokumentDetailAus({ ...neu, kiFehler: null });
  },
  // Titel, Kategorie, Datum und Notiz kommen, wenn sie fehlen, aus dem gespeicherten Stand; Freigabe und Rolle
  // behält der Dienst (beim Umhängen an einen Ort ohne Freigabe fällt sie weg).
  aendern: async (a, id, baseVersion, eingabe) => {
    verlangeSchreiben(a);
    if (baseVersion === undefined || baseVersion === null) {
      throw new EingabeFehler({ base_version: "Pflichtfeld: die zuletzt gelesene Version." });
    }
    const daten = pruefeEingabe(DOKUMENT_AENDERN_FELDER, eingabe);
    const g = await holeDokumentAngaben(a, id); // schlank: nur die ergänzten Felder, nicht das ganze Dokument samt Text
    const gespeichert = { titel: g.titel, kategorie: g.kategorie, datum: g.datum ? datumZuEingabe(g.datum) : null, notiz: g.notiz };
    const alles = ergaenze(META_FELDER, gespeichert, daten);
    const neu = await mitAussenNamen(() => aendereDokument(a, id, baseVersion, alles));
    return dokumentDetailAus({ ...neu, kiFehler: neu.kiStatus === "FEHLER" ? neu.kiFehler : null });
  },
  unterpfade: {
    datei: {
      GET: async (a, id, request) => dateiAntwort(await ladeDokumentDatei(a, id), new URL(request.url).searchParams.has("download")),
    },
    "ki-auswertung": {
      POST: async (a, id) => {
        let job;
        try {
          job = await sendeDokumentAnKi(a, id);
        } catch (fehler) {
          if (fehler instanceof KiNichtEingerichtetFehler) throw new ZugriffsFehler(fehler.message, 409);
          throw fehler;
        }
        return jsonAntwort({ dokumentId: id, jobId: job.jobId, neu: job.neu, kiStatus: "LAEUFT" }, 202, { Location: `/api/v1/dokumente/${id}` });
      },
    },
    // Paket „kauf2“: Exposé auslesen bzw. Vergleichsmiete aus einem Mietspiegel (KI, wie ki-auswertung nur REST).
    "expose-auslesen": {
      POST: async (a, id) => vorschlagStarten(() => starteExposeAuslesen(a, id), id),
    },
    "vergleichsmiete-vorschlagen": {
      POST: async (a, id, request) => {
        // Ohne Rumpf: keine Einheit gewählt; ein Rumpf, der kein JSON ist, ist ein Fehler (400) wie auf den anderen Wegen.
        const text = await request.text();
        let rumpf: unknown = {};
        if (text.trim()) {
          try {
            rumpf = JSON.parse(text);
          } catch {
            throw new EingabeFehler({ _: "Ungültiges JSON." }, "Ungültiges JSON.");
          }
        }
        return vorschlagStarten(() => starteVergleichsmieteVorschlag(a, id, rumpf), id);
      },
    },
    // Paket „kauf3“: Zustand der Bauteile aus Exposé/Foto, WEG-Unterlagen auf Warnzeichen prüfen (KI, nur REST).
    "sanierung-vorschlagen": {
      POST: async (a, id) => vorschlagStarten(() => starteSanierungsVorschlag(a, id), id),
    },
    "weg-pruefen": {
      POST: async (a, id) => vorschlagStarten(() => starteWegPruefung(a, id), id),
    },
    // Texterkennung (lokal im Worker, nichts geht nach außen); ohne installierte Programme 409.
    texterkennung: {
      POST: async (a, id) => {
        let job;
        try {
          job = await starteTexterkennung(a, id);
        } catch (fehler) {
          if (fehler instanceof TexterkennungNichtVerfuegbarFehler) throw new ZugriffsFehler(fehler.message, 409);
          throw fehler;
        }
        return jsonAntwort({ dokumentId: id, jobId: job.jobId, neu: job.neu, ocrStatus: "AUSSTEHEND" }, 202, { Location: `/api/v1/dokumente/${id}` });
      },
    },
  },
};

/** Start eines KI-Vorschlags (202 mit Ort des Vorschlags; ohne KI 409). */
async function vorschlagStarten(start: () => Promise<{ vorschlagId: string; neu: boolean }>, dokumentId: string) {
  try {
    const r = await start();
    return jsonAntwort({ dokumentId, vorschlagId: r.vorschlagId, neu: r.neu, status: "LAEUFT" }, 202, { Location: `/api/v1/exposevorschlaege/${r.vorschlagId}` });
  } catch (fehler) {
    if (fehler instanceof KiNichtEingerichtetFehler) throw new ZugriffsFehler(fehler.message, 409);
    throw fehler;
  }
}
