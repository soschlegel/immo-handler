// Angaben eines Mietvertragsentwurfs (Paket „Mietvertrag erstellen“). Reine Funktionen, auch im Browser nutzbar.
//
// Gespeichert werden die Eingaben so, wie sie im Formular stehen (Beträge als „1.234,56“, Datum als „JJJJ-MM-TT“),
// damit ein Entwurf auch mit unfertigen Eingaben zwischengespeichert werden kann. `werteAus` liest daraus die
// Werte (Cent, Datum) und meldet Eingaben, die sich nicht lesen lassen. Das Zod-Schema ist versioniert
// (`version`); ändert sich die Struktur, kommt eine neue Version mit Umwandlung in `leseAngaben` dazu.

import { z } from "zod";
import { leseDatum } from "@/lib/datum";
import { istEmailForm, MELDUNG_EMAIL } from "@/lib/email-form";
import { leseEuro } from "@/lib/geld";
import { leseIban } from "@/lib/iban";
import { MAX_SCHLUESSEL } from "@/lib/schluessel";

export const ANGABEN_VERSION = 1;

export const MIETSACHE_ARTEN = ["WOHNUNG", "EIGENTUMSWOHNUNG", "ANDERES", "HAUS"] as const;
export const RAEUME = [
  "KUECHE",
  "BAD",
  "KELLER",
  "DACHBODEN",
  "ABSTELLRAUM",
  "BALKON",
  "STELLPLATZ",
  "GARTEN",
  "SONSTIGES",
] as const;
export const MIETZEIT_ARTEN = ["UNBEFRISTET", "ZEITMIETVERTRAG"] as const;
export const BEFRISTUNGSGRUENDE = ["EIGENNUTZUNG", "BAUMASSNAHME", "DIENSTWOHNUNG"] as const;
export const MIETPREISBREMSE = ["KEINE_ANGABE", "VORMIETE", "AUSNAHME"] as const;
export const BREMSE_AUSNAHMEN = ["NEUBAU", "UMFASSENDE_MODERNISIERUNG", "MODERNISIERUNG"] as const;
export const ERHOEHUNG = ["GESETZLICH", "STAFFEL", "INDEX"] as const;
export const BETRIEBSKOSTEN_ARTEN = ["VORAUSZAHLUNG", "PAUSCHALE"] as const;
export const HEIZKOSTEN = ["IN_BETRIEBSKOSTEN", "GETRENNT", "MIETER_DIREKT"] as const;
/** Grundregel der Umlage. WEG (Vorlage 1.4) = der jeweils geltende Maßstab der Wohnungseigentümer (§ 556a Abs. 3 BGB). */
export const UMLAGESCHLUESSEL = ["WOHNFLAECHE", "MITEIGENTUM", "WEG"] as const;
/** Abweichende Schlüssel einzelner Kostenarten (Vorlage 1.4); dieselben Namen wie an den Posten der Abrechnung. */
export const KOSTENART_SCHLUESSEL = ["WOHNFLAECHE", "MITEIGENTUM", "PERSONEN", "EINHEITEN", "VERBRAUCH", "DIREKT", "WEG"] as const;
/** Kostenarten mit wählbarem Schlüssel; Heizung und Warmwasser (4–6) verteilt zwingend die HeizkostenV (§ 2 HeizkostenV). */
export const SCHLUESSEL_KOSTENARTEN = [1, 2, 3, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17] as const;
export const KAUTION_ARTEN = ["BAR", "SPARBUCH", "BUERGSCHAFT"] as const;
export const ZUSTAND = ["RENOVIERT", "UNRENOVIERT", "BESCHREIBUNG"] as const;
export const SCHOENHEITSREPARATUREN = ["GESETZLICH", "MIETER"] as const;
/** Haus (Vorlage 1.1): mitvermietetes Grundstück und wer Garten, Wege und Wartung übernimmt. */
export const GRUNDSTUECK = ["GANZ", "TEIL"] as const;
/** OFFEN = keine Regelung im Vertrag (es gilt das Gesetz). */
export const HAUS_PFLICHT = ["OFFEN", "MIETER", "VERMIETER"] as const;

/** Größte Zahl für „Personen bei Einzug“ (Vorlage 1.6) */
export const MAX_PERSONEN = 20;

export type Raum = (typeof RAEUME)[number];

/** Beschriftungen für Formular und Vertragstext. */
export const RAUM_TEXT: Record<Raum, string> = {
  KUECHE: "Küche",
  BAD: "Bad",
  KELLER: "Kellerraum",
  DACHBODEN: "Dachboden bzw. Dachbodenanteil",
  ABSTELLRAUM: "Abstellraum",
  BALKON: "Balkon bzw. Terrasse",
  STELLPLATZ: "Stellplatz bzw. Garage",
  GARTEN: "Garten bzw. Gartenanteil",
  SONSTIGES: "Sonstiges",
};

const text = (max: number) => z.string().max(max, `Höchstens ${max} Zeichen.`).default("");
const wahl = <T extends readonly [string, ...string[]]>(werte: T, standard: T[number]) =>
  z.enum(werte).catch(standard).default(standard);
/** Auswahl, die bewusst getroffen werden muss (leer = noch nicht gewählt). */
const wahlOffen = <T extends readonly [string, ...string[]]>(werte: T) =>
  z.union([z.enum(werte), z.literal("")]).catch("").default("");
const schalter = z.boolean().catch(false).default(false);

const umlageFelder = {
  schluessel: wahl(UMLAGESCHLUESSEL, "WOHNFLAECHE"),
  /** ergänzt ohne neue Angaben-Version: fehlt in älteren Entwürfen = keine Ausnahmen */
  jeKostenart: z
    .array(z.object({ nr: z.literal(SCHLUESSEL_KOSTENARTEN), schluessel: z.enum(KOSTENART_SCHLUESSEL) }))
    .max(SCHLUESSEL_KOSTENARTEN.length)
    .catch([])
    .default([]),
};
/** Umlageschlüssel je Kostenart: im Vertrag Teil der Betriebskosten, am Wohnobjekt als Vorgabe gespeichert. */
export const umlageSchema = z.object(umlageFelder);
export type Umlage = z.output<typeof umlageSchema>;

export const angabenSchema = z.object({
  version: z.literal(ANGABEN_VERSION).default(ANGABEN_VERSION),
  vermieter: z
    .object({ name: text(200), anschrift: text(500), vertreter: text(200), email: text(200), telefon: text(50) })
    .prefault({}),
  /** Paket „eigentuemer“: weitere Vermieter (Miteigentümer) neben dem ersten; fehlt in älteren Entwürfen = keine */
  weitereVermieter: z
    .array(z.object({ name: text(200), anschrift: text(500) }))
    .max(9, "Höchstens 10 Vermieter.")
    .catch([])
    .default([]),
  /** E-Mail und Telefon (Paket „mieterkontakt“) freiwillig; fehlen in älteren Entwürfen = leer, dann nennt der Vertrag sie nicht */
  mieter: z
    .array(z.object({ name: text(200), geburtsdatum: text(20), anschrift: text(500), email: text(200), telefon: text(50) }))
    .max(10, "Höchstens 10 Mieter.")
    .default([]),
  mietsache: z
    .object({
      art: wahl(MIETSACHE_ARTEN, "WOHNUNG"),
      artText: text(100),
      bezeichnung: text(100),
      lage: text(200),
      strasse: text(200),
      plz: text(10),
      ort: text(200),
      wohnflaeche: text(20),
      zimmer: text(20),
      /** Vorlage 1.6 (Paket „belegung“): Personen bei Einzug, freiwillig; fehlt in älteren Entwürfen = keine Angabe */
      personen: text(5),
      raeume: z.array(z.enum(RAEUME)).max(RAEUME.length).catch([]).default([]),
      raeumeText: text(500),
      schluessel: z
        .array(z.object({ art: text(100), anzahl: text(5) }))
        .max(MAX_SCHLUESSEL, `Höchstens ${MAX_SCHLUESSEL} Schlüsselarten.`)
        .default([]),
    })
    .prefault({}),
  /** nur bei mietsache.art = HAUS (ergänzt ohne neue Angaben-Version: fehlt in älteren Entwürfen, dann Vorgaben) */
  haus: z
    .object({
      grundstueck: wahl(GRUNDSTUECK, "GANZ"),
      grundstueckFlaeche: text(20),
      grundstueckText: text(1000),
      garten: wahl(HAUS_PFLICHT, "OFFEN"),
      gartenText: text(1000),
      wege: wahl(HAUS_PFLICHT, "OFFEN"),
      wartung: wahl(HAUS_PFLICHT, "OFFEN"),
    })
    .prefault({}),
  mietzeit: z
    .object({
      beginn: text(20),
      art: wahl(MIETZEIT_ARTEN, "UNBEFRISTET"),
      verzicht: schalter,
      verzichtBis: text(20),
      ende: text(20),
      grund: wahlOffen(BEFRISTUNGSGRUENDE),
      grundText: text(1000),
    })
    .prefault({}),
  miete: z
    .object({
      grundmiete: text(30),
      bremse: wahl(MIETPREISBREMSE, "KEINE_ANGABE"),
      vormiete: text(30),
      ausnahme: wahlOffen(BREMSE_AUSNAHMEN),
      bremseText: text(1000),
      erhoehung: wahl(ERHOEHUNG, "GESETZLICH"),
      staffeln: z
        .array(z.object({ ab: text(20), betrag: text(30) }))
        .max(10, "Höchstens 10 Staffeln.")
        .default([]),
    })
    .prefault({}),
  betriebskosten: z
    .object({
      art: wahl(BETRIEBSKOSTEN_ARTEN, "VORAUSZAHLUNG"),
      betrag: text(30),
      heizung: wahl(HEIZKOSTEN, "IN_BETRIEBSKOSTEN"),
      heizBetrag: text(30),
      sonstige: text(1000),
      ...umlageFelder,
      /** Vorlage 1.4: Klausel für Kosten, die während der Mietzeit neu entstehen (nur bei Vorauszahlung) */
      neueKosten: schalter,
    })
    .prefault({}),
  /**
   * Vorlage 1.5 (Paket „hausstrom“): Strom der Wohnung aus einer Anlage des Hauses, in der Vorauszahlung auf Betriebskosten enthalten. Ergänzt ohne
   * neue Angaben-Version: fehlt in älteren Entwürfen = aus. Regeln und Rechtsstand: ./strom.ts
   */
  strom: z.object({ aktiv: schalter, anlage: text(150) }).prefault({}),
  zahlung: z
    .object({ iban: text(50), inhaber: text(200), bank: text(200), lastschrift: schalter })
    .prefault({}),
  kaution: z.object({ betrag: text(30), art: wahl(KAUTION_ARTEN, "BAR") }).prefault({}),
  zustand: z
    .object({ art: wahlOffen(ZUSTAND), beschreibung: text(2000), protokoll: z.boolean().catch(true).default(true) })
    .prefault({}),
  schoenheitsreparaturen: wahl(SCHOENHEITSREPARATUREN, "GESETZLICH"),
  kleinreparaturen: z.object({ aktiv: schalter, einzel: text(30), jahr: text(30) }).prefault({}),
  anlagen: z
    .object({
      hausordnung: schalter,
      energieausweis: schalter,
      energieausweisDatum: text(20),
      datenschutz: schalter,
      weitere: text(1000),
    })
    .prefault({}),
  sondervereinbarungen: text(5000),
  abschluss: z.object({ ort: text(200), datum: text(20) }).prefault({}),
});

export type Angaben = z.output<typeof angabenSchema>;

/** Liest gespeicherte Angaben (JSON aus der Datenbank) in die aktuelle Version. */
export function leseAngaben(json: unknown): Angaben {
  return angabenSchema.parse(json ?? {});
}

/** Leere Angaben mit allen Vorgaben. */
export function leereAngaben(): Angaben {
  return angabenSchema.parse({});
}

// ---------------------------------------------------------------------------
// Werte: gelesene Eingaben (Cent, Datum)
// ---------------------------------------------------------------------------

export interface Werte {
  angaben: Angaben;
  mieter: { name: string; geburtsdatum: Date | null; anschrift: string; email: string; telefon: string }[];
  wohnflaeche: string | null;
  zimmer: string | null;
  /** Personen bei Einzug; null = keine Angabe */
  personen: number | null;
  grundstueckFlaeche: string | null;
  schluessel: { art: string; anzahl: number | null }[];
  beginn: Date | null;
  verzichtBis: Date | null;
  ende: Date | null;
  grundmiete: number | null;
  vormiete: number | null;
  staffeln: { ab: Date | null; betrag: number | null }[];
  bkBetrag: number | null;
  heizBetrag: number | null;
  iban: string | null;
  kaution: number | null;
  kleinEinzel: number | null;
  kleinJahr: number | null;
  energieausweisDatum: Date | null;
  abschlussDatum: Date | null;
}

/** Ergebnis des Lesens: Werte und Meldungen je Feld (Pfad wie „miete.staffeln.0.ab“). */
export interface Gelesen {
  werte: Werte;
  fehler: Record<string, string>;
}

const MELDUNG_BETRAG = "Bitte einen Betrag wie 850 oder 1.234,56 angeben.";
const MELDUNG_DATUM = "Bitte ein gültiges Datum angeben.";

/** Liest alle Eingaben. Leere Felder ergeben null (ob sie Pflicht sind, prüft `pruefeAngaben`). */
export function werteAus(angaben: Angaben): Gelesen {
  const fehler: Record<string, string> = {};
  const euro = (pfad: string, s: string) => {
    if (!s.trim()) return null;
    const c = leseEuro(s);
    if (c === null) fehler[pfad] = MELDUNG_BETRAG;
    return c;
  };
  const datum = (pfad: string, s: string) => {
    if (!s.trim()) return null;
    const d = leseDatum(s);
    if (!d) fehler[pfad] = MELDUNG_DATUM;
    return d;
  };
  const dezimal = (pfad: string, s: string, max: number) => {
    const t = s.trim();
    if (!t) return null;
    if (!/^\d+(?:[.,]\d{1,2})?$/.test(t) || Number(t.replace(",", ".")) > max) {
      fehler[pfad] = "Bitte eine Zahl wie 65,5 angeben.";
      return null;
    }
    return t.replace(".", ",");
  };
  const email = (pfad: string, s: string) => {
    const t = s.trim();
    if (t && !istEmailForm(t)) fehler[pfad] = MELDUNG_EMAIL;
    return t;
  };
  const a = angaben;
  const schluessel = a.mietsache.schluessel.map((s, i) => {
    const t = s.anzahl.trim();
    if (!t) return { art: s.art.trim(), anzahl: null };
    if (!/^\d{1,3}$/.test(t) || Number(t) < 1) {
      fehler[`mietsache.schluessel.${i}.anzahl`] = "Bitte eine Anzahl wie 2 angeben.";
      return { art: s.art.trim(), anzahl: null };
    }
    return { art: s.art.trim(), anzahl: Number(t) };
  });
  let personen: number | null = null;
  const personenText = a.mietsache.personen.trim();
  if (/^\d{1,2}$/.test(personenText) && Number(personenText) >= 1 && Number(personenText) <= MAX_PERSONEN) personen = Number(personenText);
  else if (personenText) fehler["mietsache.personen"] = `Bitte eine ganze Zahl von 1 bis ${MAX_PERSONEN} angeben oder das Feld leer lassen.`;
  let iban: string | null = null;
  if (a.zahlung.iban.trim()) {
    const g = leseIban(a.zahlung.iban);
    if (g.ok) iban = g.iban;
    else fehler["zahlung.iban"] = g.meldung;
  }
  const werte: Werte = {
    angaben,
    mieter: a.mieter.map((m, i) => ({
      name: m.name.trim(),
      geburtsdatum: datum(`mieter.${i}.geburtsdatum`, m.geburtsdatum),
      anschrift: m.anschrift.trim(),
      email: email(`mieter.${i}.email`, m.email),
      telefon: m.telefon.trim(),
    })),
    wohnflaeche: dezimal("mietsache.wohnflaeche", a.mietsache.wohnflaeche, 10000),
    zimmer: dezimal("mietsache.zimmer", a.mietsache.zimmer, 100),
    personen,
    grundstueckFlaeche: dezimal("haus.grundstueckFlaeche", a.haus.grundstueckFlaeche, 1_000_000),
    schluessel,
    beginn: datum("mietzeit.beginn", a.mietzeit.beginn),
    verzichtBis: datum("mietzeit.verzichtBis", a.mietzeit.verzichtBis),
    ende: datum("mietzeit.ende", a.mietzeit.ende),
    grundmiete: euro("miete.grundmiete", a.miete.grundmiete),
    vormiete: euro("miete.vormiete", a.miete.vormiete),
    staffeln: a.miete.staffeln.map((s, i) => ({
      ab: datum(`miete.staffeln.${i}.ab`, s.ab),
      betrag: euro(`miete.staffeln.${i}.betrag`, s.betrag),
    })),
    bkBetrag: euro("betriebskosten.betrag", a.betriebskosten.betrag),
    heizBetrag: euro("betriebskosten.heizBetrag", a.betriebskosten.heizBetrag),
    iban,
    kaution: euro("kaution.betrag", a.kaution.betrag),
    kleinEinzel: euro("kleinreparaturen.einzel", a.kleinreparaturen.einzel),
    kleinJahr: euro("kleinreparaturen.jahr", a.kleinreparaturen.jahr),
    energieausweisDatum: datum("anlagen.energieausweisDatum", a.anlagen.energieausweisDatum),
    abschlussDatum: datum("abschluss.datum", a.abschluss.datum),
  };
  return { werte, fehler };
}
