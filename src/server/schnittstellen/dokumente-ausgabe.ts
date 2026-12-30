// Ausgabe der Art „dokumente“ für REST und MCP (Paket „pflege3“: aus dokumente.ts gelöst): Liste, Einzelheiten und
// der ausgelesene Text abschnittsweise. Reine Funktionen; nimmt die Ergebnisse der Dienste.

import { datumZuEingabe } from "@/lib/datum";
import { HINWEIS_GRUNDLAGE_TEXTERKENNUNG, type KiGrundlage } from "@/lib/ki-grundlage";
import { HINWEIS_TEXTERKENNUNG, seitenText } from "@/lib/texterkennung";
import type { VorgangAngabe } from "@/lib/vorgang/vorgang";
import { vorgangAus } from "./vorgang";

/** Text je Abruf: Standard und Höchstwert (Zeichen). */
export const TEXT_STANDARD = 50_000;
export const TEXT_MAX = 1_000_000;

export const HINWEIS_GESCHUETZT = "Geschütztes Dokument (Selbstauskunft oder Nachweis eines Mieters): Der Inhalt ist nur in der Web-Oberfläche einsehbar.";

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
  geschuetzt?: boolean;
  loeschenAb?: Date | null;
  abrechnungsRolle: string | null;
  wohnobjektId: string | null;
  wohnungId: string | null;
  mietverhaeltnisId: string | null;
  abrechnungId: string | null;
  emailId: string | null;
  zuVorgang?: VorgangAngabe | null;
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
    // Paket „vorgang“: Schaden, Aufgabe … zusätzlich zum Ort; null auch, wenn die Person ihn nicht sehen darf
    vorgang: vorgangAus(d.zuVorgang),
    fuerMieter: d.fuerMieter,
    loeschenAb: d.loeschenAb ? datumZuEingabe(d.loeschenAb) : null,
    // Paket „interessenten“: nur dass es das Dokument gibt; Inhalt und Notiz nie über Schnittstellen
    geschuetzt: d.geschuetzt === true,
    ...(d.geschuetzt ? { hinweis: HINWEIS_GESCHUETZT } : {}),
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
    notiz: d.geschuetzt ? null : d.notiz,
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
