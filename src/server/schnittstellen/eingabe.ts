// Eingaben von REST und MCP → Eingaben der Dienste. Außen gelten Cent als ganze Zahl, Datum als
// „JJJJ-MM-TT“ und Zahlen als JSON-Zahlen; die Dienste nehmen Formular-Texte (Euro-Text usw.) und prüfen
// dort alle Fachregeln. Hier wird nur die Form geprüft und umgesetzt. Reine Funktionen.

import { z } from "zod";
import { KONTAKT_ROLLEN } from "@/lib/kontakt-rolle";
import { GEWERKE } from "@/lib/kontakte/gewerk";
import { EINHEIT_ARTEN } from "@/lib/nutzung";
import { MIETER_ANREDEN } from "@/lib/schreiben/anrede";
import { WAEHLBARE_STATUS } from "@/lib/objekt-status";
import { EingabeFehler } from "@/server/access/fehler";
import { FERNABLESBAR_ANTWORTEN } from "@/lib/nebenkosten/fernablesung";
import { feldFehlerAus } from "@/server/dienste/schemata";

export const MELDUNG_TEXT = "Bitte einen Text oder null angeben.";
const MELDUNG_CENT = "Bitte einen Betrag in Cent als ganze Zahl ≥ 0 angeben, z. B. 85000 für 850,00 €.";
export const MELDUNG_DATUM = "Bitte ein Datum als JJJJ-MM-TT angeben.";
const MELDUNG_GANZ = "Bitte eine ganze Zahl angeben.";
const MELDUNG_ZAHL = "Bitte eine Zahl ≥ 0 angeben.";

export const text = () => z.string({ error: MELDUNG_TEXT }).nullable().optional();
const cent = () => z.number({ error: MELDUNG_CENT }).int(MELDUNG_CENT).min(0, MELDUNG_CENT).nullable().optional();
export const datum = () =>
  z
    .string({ error: MELDUNG_DATUM })
    .regex(/^\d{4}-\d{2}-\d{2}$/, MELDUNG_DATUM)
    .nullable()
    .optional();
const ganz = () => z.number({ error: MELDUNG_GANZ }).int(MELDUNG_GANZ).nullable().optional();
const dezimal = () => z.number({ error: MELDUNG_ZAHL }).min(0, MELDUNG_ZAHL).nullable().optional();
const id = () => z.string({ error: "Bitte eine Id angeben." });

/** `id` eines vorhandenen Mieters beim Ändern mitgeben, damit er (und sein Mieter-Zugang) erhalten bleibt. */
const mieter = z.object({
  id: text(),
  name: text(),
  email: text(),
  telefon: text(),
  anrede: z
    .enum(MIETER_ANREDEN, { error: `Bitte ${MIETER_ANREDEN.join(", ")} oder null angeben.` })
    .nullable()
    .optional()
    .describe("Anrede in Schreiben: HERR, FRAU, FREI (eigene Zeile in anredeFrei) oder null = „Guten Tag Vorname Nachname“; fehlt = bleibt."),
  anredeNachname: text().describe("Nachname für die Anrede, wenn er sich nicht aus dem Namen ergibt (z. B. bei zwei Nachnamen); null = abgeleitet."),
  anredeFrei: text().describe("Nur bei FREI (dann Pflicht): die ganze Anredezeile, z. B. „Sehr geehrte Familie Muster“."),
  geburtsdatum: datum().describe("Geburtsdatum für den Mietvertrag; fehlt = bleibt, null = keine Angabe."),
  bisherigeAnschrift: text().describe("Bisherige Anschrift für den Mietvertrag; fehlt = bleibt, null = keine Angabe."),
});

// Felder je Art, wie sie außen heißen (gleich der Ausgabe). Alle optional: Pflichtfelder prüft der Dienst
// mit seinen Meldungen; beim Ändern werden fehlende Felder aus dem gespeicherten Stand übernommen.

export const HAUSVERWALTUNG_FELDER = {
  name: text(),
  ansprechpartner: text(),
  email: text(),
  telefon: text(),
  anschrift: text(),
  notiz: text(),
};

export const WOHNOBJEKT_FELDER = {
  name: text(),
  strasse: text(),
  plz: text(),
  ort: text(),
  baujahr: ganz(),
  hausverwaltungId: text(),
  weg: z
    .boolean({ error: "Bitte true oder false angeben." })
    .optional()
    .describe("Gibt es eine WEG? Ohne WEG keine Hausgeld-Abrechnung (Standard beim Anlegen: true)."),
  notiz: text(),
  // Paket „kaufrechner“: BESTAND ist hier nicht wählbar – in den Bestand übernimmt nur ein Mensch in der Web-Oberfläche.
  status: z
    .enum(WAEHLBARE_STATUS, { error: `Bitte einen dieser Status angeben: ${WAEHLBARE_STATUS.join(", ")}.` })
    .optional()
    .describe("Kaufkandidat (ZU_PRUEFEN, KAUFINTERESSE, BESICHTIGT, ANGEBOT) oder VERWORFEN; fehlt er, bleibt der Status (Anlegen: Bestand)."),
  bundesland: text().describe("Kürzel des Bundeslands (BW, BY, BE, BB, HB, HH, HE, MV, NI, NW, RP, SL, SN, ST, SH, TH) für die Grunderwerbsteuer."),
  angebotspreisCent: cent(),
  anzeigeUrl: text().describe("Link zur Anzeige (nur https). Abgerufen wird er nur, wenn ein Mensch in der Web-Oberfläche „Anzeige abrufen“ wählt."),
  ...vergleichsmieteFelder(),
  mietpreisbremse: z
    .boolean({ error: "Bitte true oder false angeben." })
    .optional()
    .describe("Mietpreisbremse gilt hier (§ 556d BGB, Gebiet laut Landesverordnung)."),
  kappungsgrenze15: z.boolean({ error: "Bitte true oder false angeben." }).optional().describe("Abgesenkte Kappungsgrenze 15 % (§ 558 Abs. 3 BGB)."),
  entfernungKm: z
    .number({ error: MELDUNG_ZAHL })
    .min(0, MELDUNG_ZAHL)
    .nullable()
    .optional()
    .describe("Einfache Entfernung von der Wohnung des Vermieters zum Objekt in Kilometern (höchstens eine Nachkommastelle); Vorgabe für erfasse_anfahrt."),
  // Paket „stichtage“
  fernablesbar: z
    .enum(FERNABLESBAR_ANTWORTEN, { error: `Bitte eine Antwort angeben: ${FERNABLESBAR_ANTWORTEN.join(", ")} oder null.` })
    .nullable()
    .optional()
    .describe("Prüfpunkt: Sind Zähler und Heizkostenverteiler der zentralen Heizung aus der Ferne ablesbar (§ 5 Abs. 3 HeizkostenV, Frist 31.12.2026)? NICHT_NOETIG = keine zentrale Heizung oder Ausnahme; null = nicht beantwortet. Nie raten, beim Nutzer erfragen."),
  fernablesbarAm: datum().describe("Stand der Antwort."),
  fernablesbarQuelle: text().describe("Quelle der Antwort, z. B. „laut Messdienst“."),
  fernablesbarNotiz: text(),
  verbrauchsinfo: z.boolean({ error: "Bitte true, false oder null angeben." }).nullable().optional().describe("Wird die monatliche Verbrauchsinformation nach § 6a HeizkostenV verschickt? null = nicht angegeben."),
  verbrauchsinfoVon: text().describe("Wer sie verschickt."),
};

/** Ortsübliche Vergleichsmiete je m² (Paket „kauf2“): am Wohnobjekt als Vorgabe, an der Einheit abweichend. */
function vergleichsmieteFelder() {
  return {
    vergleichsmieteVonCent: cent().describe("Vergleichsmiete je m² und Monat, untere Grenze der Spanne in Cent (950 = 9,50 €/m²)."),
    vergleichsmieteBisCent: cent().describe("Obere Grenze der Spanne in Cent je m² (bei einem einzelnen Wert gleich von)."),
    vergleichsmieteMittelCent: cent().describe("Mittelwert in Cent je m² (optional, innerhalb der Spanne)."),
    vergleichsmieteQuelle: text().describe("Quelle, z. B. „Mietspiegel Leipzig 2025, Baualter 1991–2002, 60–80 m², mittlere Lage“."),
    vergleichsmieteStand: datum(),
    vergleichsmieteDokumentId: text().describe("Id eines Dokuments der Kategorie MIETSPIEGEL."),
  };
}

export const WOHNUNG_FELDER = {
  art: z
    .enum(EINHEIT_ARTEN, { error: `Bitte eine Art angeben: ${EINHEIT_ARTEN.join(", ")}.` })
    .optional()
    .describe("Art der Einheit: WOHNUNG (Standard), HAUS oder STELLPLATZ (auch Garage)."),
  bezeichnung: text(),
  lage: text(),
  wegNummer: text(),
  miteigentumsanteil: text(),
  wohnflaecheQm: dezimal(),
  zimmer: dezimal(),
  grundstuecksflaecheQm: dezimal(),
  kaufdatum: datum(),
  kaufpreisCent: cent(),
  notar: text(),
  grundbuch: text(),
  notiz: text(),
  anschriftStrasse: text().describe("Straße und Hausnummer der Einheit für Schreiben, wenn sie von der des Wohnobjekts abweicht."),
  anschriftZusatz: text().describe("Zusatz zur Anschrift der Einheit, z. B. „App. 3“; steht in Schreiben hinter der Straße."),
  schluessel: z
    .array(z.object({ art: z.string({ error: "Bitte die Art als Text angeben." }), anzahl: z.number({ error: MELDUNG_GANZ }).int(MELDUNG_GANZ) }), {
      error: "Bitte eine Liste von Schlüsseln angeben.",
    })
    .nullable()
    .optional()
    .describe(
      "Schlüssel der Einheit: Liste mit art (z. B. „Haustür“, höchstens 80 Zeichen, jede Art einmal) und anzahl (1–99), höchstens 20 Arten. " +
        "Ersetzt die ganze Liste; fehlt = bleibt, null oder [] = keine. Vorschlag für neue Vertragsbedingungen und Übergabeprotokolle.",
    ),
  ...vergleichsmieteFelder(),
};

export const MIETVERHAELTNIS_FELDER = {
  beginn: datum(),
  ende: datum(),
  kaltmieteCent: cent(),
  nebenkostenVorauszahlungCent: cent(),
  kautionCent: cent(),
  notiz: text(),
  personen: z.number({ error: "Bitte eine Personenzahl von 1 bis 99 angeben." }).int().min(1).max(99).nullable().optional().describe("Zahl der Bewohner (Schlüssel „Personen“ der Nebenkostenabrechnung)."),
  anschriftNachAuszugStrasse: text().describe("Anschrift nach Auszug: Straße und Hausnummer. Schreiben nach Mietende gehen dorthin."),
  anschriftNachAuszugPlz: text().describe("Anschrift nach Auszug: Postleitzahl."),
  anschriftNachAuszugOrt: text().describe("Anschrift nach Auszug: Ort."),
  kontoAb: datum().describe(
    "„Konto geführt ab“ (JJJJ-MM-TT; zählt ab dem Monatsersten): Monate davor gelten als ausgeglichen – kein Rückstand, keine Erinnerung, kein Mahnwesen. null = ab Mietbeginn. Für nachgetragene alte Mietverhältnisse, z. B. der Erste des laufenden Monats. Nebenkostenabrechnung und Steuer bleiben unberührt.",
  ),
  kontoAnfangssaldoCent: z
    .number({ error: MELDUNG_GANZ })
    .int(MELDUNG_GANZ)
    .nullable()
    .optional()
    .describe("Anfangsstand des Mietkontos zum Startpunkt in Cent: positiv = Rückstand des Mieters, negativ = Guthaben; nur mit kontoAb (sonst 0)."),
  mieter: z.array(mieter, { error: "Bitte eine Liste von Mietern angeben." }).optional(),
};

export const SELBSTNUTZUNG_FELDER = {
  beginn: datum(),
  ende: datum(),
  notiz: text(),
};

const MELDUNG_ROLLE = `Bitte eine Rolle angeben: ${KONTAKT_ROLLEN.join(", ")}.`;

export const KONTAKT_FELDER = {
  rolle: z
    .enum(KONTAKT_ROLLEN, { error: MELDUNG_ROLLE })
    .nullable()
    .optional()
    .describe(
      "Am Wohnobjekt: WEG_VERWALTUNG, MIETVERWALTUNG, HAUSMEISTER, VERWALTUNGSBEIRAT, HANDWERKER, VERSORGER, SONSTIGE. " +
        "Am Mietverhältnis: BUERGE, BETREUER, ANGEHOERIGE, ANSPRECHPARTNER, SONSTIGE.",
    ),
  bezeichnung: text(),
  name: text(),
  firma: text(),
  email: text(),
  telefon: text(),
  mobil: text(),
  anschrift: text(),
  notiz: text(),
  gewerke: z
    .array(z.enum(GEWERKE, { error: `Bitte Gewerke angeben: ${GEWERKE.join(", ")}.` }), { error: "Bitte eine Liste von Gewerken angeben." })
    .nullable()
    .optional()
    .describe("Nur bei HANDWERKER und VERSORGER; ersetzt die ganze Liste."),
  bevorzugt: z.boolean({ error: "Bitte true oder false angeben." }).nullable().optional().describe("Nur bei HANDWERKER und VERSORGER: im Schadensfall zuerst anbieten."),
};

/** Anlegen: genau eine Ortsangabe (prüft der Dienst). Danach ändert die Zuordnung nur ein Mensch in der Web-Oberfläche. */
export const KONTAKT_ANLEGEN_FELDER = {
  wohnobjektId: text().describe("Ein Wohnobjekt. Genau eines von wohnobjektId, wohnobjektIds und mietverhaeltnisId angeben."),
  wohnobjektIds: z.array(z.string()).max(100).nullable().optional().describe("Mehrere Wohnobjekte, für die der Kontakt gilt."),
  mietverhaeltnisId: text().describe("Ein Mietverhältnis (Bürge, Betreuer, Angehörige …)."),
  ...KONTAKT_FELDER,
};

export const WOHNUNG_ANLEGEN_FELDER = { wohnobjektId: id(), ...WOHNUNG_FELDER };
/** Paket „hinweise“: nur beim Ändern; fehlt das Feld, bleibt der Wert. */
export const WOHNUNG_AENDERN_FELDER = {
  ...WOHNUNG_FELDER,
  ohneAbschreibung: z
    .boolean({ error: "Bitte true oder false angeben." })
    .optional()
    .describe(
      "Bewusst ohne Abschreibung (z. B. Stellplatz ohne Gebäudeanteil, bereits voll abgeschrieben): kein Hinweis „keine Abschreibung erfasst“ im Steuer-Report. " +
        "Nicht möglich, solange an der Einheit oder ihrem Objekt eine Abschreibungsreihe hängt; das Anlegen einer Reihe setzt ihn zurück. false entfernt auch den Grund.",
    ),
  ohneAbschreibungGrund: text().describe("Kurzer Grund zu ohneAbschreibung (höchstens 200 Zeichen)."),
};
/** Paket „kaution2“: nur beim Ändern; Rückfrage wie `verteilungBestaetigt` bei Buchungen, wird nicht gespeichert. */
export const MIETVERHAELTNIS_AENDERN_FELDER = {
  ...MIETVERHAELTNIS_FELDER,
  mietzeitBestaetigt: z
    .boolean({ error: "Bitte true oder false angeben." })
    .optional()
    .describe(
      "Nur nach Rückfrage beim Nutzer true: Ändern sich beginn oder ende und damit die Mietzeit im Zeitraum einer versendeten oder erledigten " +
        "Nebenkostenabrechnung, verlangt die App diese Bestätigung, sonst 422 mit den betroffenen Abrechnungen. Deren Zahlen bleiben stehen.",
    ),
};
export const MIETVERHAELTNIS_ANLEGEN_FELDER = { wohnungId: id(), ...MIETVERHAELTNIS_FELDER };
export const SELBSTNUTZUNG_ANLEGEN_FELDER = { wohnungId: id(), ...SELBSTNUTZUNG_FELDER };

export type Felder = Record<string, z.ZodType>;

/** Außen „…Cent“, im Dienst Euro-Text unter anderem Namen. */
const CENT_FELDER: Record<string, string> = {
  kaufpreisCent: "kaufpreis",
  angebotspreisCent: "angebotspreis",
  kaltmieteCent: "kaltmiete",
  nebenkostenVorauszahlungCent: "nebenkostenVorauszahlung",
  kautionCent: "kaution",
  vergleichsmieteVonCent: "vergleichsmieteVon",
  vergleichsmieteBisCent: "vergleichsmieteBis",
  vergleichsmieteMittelCent: "vergleichsmieteMittel",
};
/** Paket „einstieg2“: Außen Cent mit Vorzeichen, im Dienst Euro-Text mit „-“ (Anfangsstand des Mietkontos). */
const SALDO_FELDER: Record<string, string> = {
  kontoAnfangssaldoCent: "kontoAnfangssaldo",
};
/** Paket „steuer2“: Zahl außen, Text unter anderem Namen im Dienst. */
const ZAHL_FELDER: Record<string, string> = {
  entfernungKm: "entfernung",
};
const DIENST_ZU_AUSSEN: Record<string, string> = {
  ...Object.fromEntries(Object.entries(ZAHL_FELDER).map(([aussen, innen]) => [innen, aussen])),
  ...Object.fromEntries(Object.entries(CENT_FELDER).map(([aussen, innen]) => [innen, aussen])),
  ...Object.fromEntries(Object.entries(SALDO_FELDER).map(([aussen, innen]) => [innen, aussen])),
  baseVersion: "base_version",
};

/** Ganze Cent → Euro-Text, den `leseEuro` exakt zurückliest („123456“ → „1234,56“). */
export function centZuText(cent: number): string {
  return `${Math.floor(cent / 100)},${String(cent % 100).padStart(2, "0")}`;
}

/**
 * Prüft ein JSON-Objekt gegen die Felder einer Art (unbekannte Felder sind Fehler) und liefert es zurück.
 * Wirft EingabeFehler mit Meldungen je Feld.
 */
export function pruefeEingabe(felder: Felder, eingabe: unknown): Record<string, unknown> {
  if (typeof eingabe !== "object" || eingabe === null || Array.isArray(eingabe)) {
    throw new EingabeFehler({ _: "Bitte ein JSON-Objekt senden." }, "Bitte ein JSON-Objekt senden.");
  }
  const unbekannt = Object.keys(eingabe).filter((k) => !(k in felder));
  if (unbekannt.length > 0) {
    throw new EingabeFehler(Object.fromEntries(unbekannt.map((k) => [k, "Unbekanntes Feld."])));
  }
  const ergebnis = z.object(felder).safeParse(eingabe);
  if (!ergebnis.success) throw new EingabeFehler(feldFehlerAus(ergebnis.error));
  return Object.fromEntries(Object.entries(ergebnis.data).filter(([, v]) => v !== undefined));
}

/** Geprüfte Außen-Eingabe → Eingabe für die Dienste (Cent → Euro-Text, Zahlen → Text). */
export function zuDienstEingabe(daten: Record<string, unknown>): Record<string, unknown> {
  const aus: Record<string, unknown> = {};
  for (const [schluessel, wert] of Object.entries(daten)) {
    if (wert === undefined) continue;
    if (schluessel in CENT_FELDER) {
      aus[CENT_FELDER[schluessel]] = typeof wert === "number" ? centZuText(wert) : null;
    } else if (schluessel in SALDO_FELDER) {
      aus[SALDO_FELDER[schluessel]] = typeof wert === "number" ? `${wert < 0 ? "-" : ""}${centZuText(Math.abs(wert))}` : null;
    } else if (schluessel in ZAHL_FELDER) {
      aus[ZAHL_FELDER[schluessel]] = typeof wert === "number" ? String(wert) : wert;
    } else if (typeof wert === "number") {
      aus[schluessel] = String(wert);
    } else {
      aus[schluessel] = wert;
    }
  }
  return aus;
}

/** Meldungen der Dienste tragen deren Feldnamen; nach außen gelten die Außen-Namen („kaltmiete“ → „kaltmieteCent“). */
export function feldnamenNachAussen(fehler: unknown): unknown {
  if (!(fehler instanceof EingabeFehler)) return fehler;
  const felder: Record<string, string> = {};
  for (const [schluessel, meldung] of Object.entries(fehler.feldFehler)) {
    const [kopf, ...rest] = schluessel.split(".");
    felder[[DIENST_ZU_AUSSEN[kopf] ?? kopf, ...rest].join(".")] = meldung;
  }
  return new EingabeFehler(felder, fehler.message);
}

/** Übernimmt für Felder, die nicht übergeben wurden, den gespeicherten Stand (Ausgabe-Form). */
export function ergaenze(
  felder: Felder,
  gespeichert: Record<string, unknown>,
  aenderung: Record<string, unknown>,
): Record<string, unknown> {
  const basis: Record<string, unknown> = {};
  for (const k of Object.keys(felder)) if (k in gespeichert) basis[k] = gespeichert[k];
  return { ...basis, ...aenderung };
}
