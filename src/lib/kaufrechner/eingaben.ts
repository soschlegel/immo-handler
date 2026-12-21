// Eingaben eines Szenarios im Kaufrechner (Paket „kaufrechner“). Gespeichert als geprüftes JSON am Szenario
// (`Szenario.eingaben`), nicht als Spalten: Die Eingaben sind verschachtelt (mehrere Darlehen), werden nie in SQL
// gefiltert und wachsen mit den Stufen 2 und 3 (Vergleichsmiete, Sanierung). Jedes Feld hat eine Vorgabe
// (`default`/`catch`), darum bleiben ältere Szenarien lesbar; `version` zählt hoch, wenn sich die Bedeutung eines
// Feldes ändert (dann Umrechnung in `leseEingaben`).
//
// Einheiten: Geld in ganzen Cent, Prozentsätze in Basispunkten (1 % = 100 bp, 3,85 % = 385 bp), Laufzeiten in
// ganzen Jahren bzw. Monaten. Keine Gleitkommazahlen in gespeicherten Werten.

import { z } from "zod";

export const EINGABEN_VERSION = 1;

/** Obergrenzen gegen Unsinn und Überlauf (Cent-Beträge bleiben weit unter 2^53). */
export const MAX_BETRAG_CENT = 10_000_000_000; // 100 Mio. €
export const MAX_ZINS_BP = 2_000; // 20 % p. a.
export const MAX_DARLEHEN = 5;

const cent = (vorgabe = 0) => z.number().int().min(0).max(MAX_BETRAG_CENT).catch(vorgabe).default(vorgabe);
const bp = (vorgabe: number, max = 10_000) => z.number().int().min(0).max(max).catch(vorgabe).default(vorgabe);
/** null = Vorgabe aus den Daten (Bundesland, Baujahr, Sollzins + 1 Prozentpunkt). */
const bpOderVorgabe = (max = 10_000) => z.number().int().min(0).max(max).nullable().catch(null).default(null);

export const TILGUNGSARTEN = ["tilgung", "rate"] as const;
export type Tilgungsart = (typeof TILGUNGSARTEN)[number];

export const darlehenEingabeSchema = z.object({
  /** Bank oder Bezeichnung, z. B. „Hausbank“, „KfW 124“. */
  name: z.string().trim().max(100).catch("Darlehen").default("Darlehen"),
  betragCent: cent(),
  sollzinsBp: bp(350, MAX_ZINS_BP),
  /** „tilgung“: Rate aus Sollzins + anfänglicher Tilgung; „rate“: feste Monatsrate. */
  tilgungsart: z.enum(TILGUNGSARTEN).catch("tilgung").default("tilgung"),
  anfTilgungBp: bp(200, MAX_ZINS_BP),
  /** nur bei tilgungsart „rate“ */
  rateCent: cent(),
  zinsbindungJahre: z.number().int().min(1).max(40).catch(10).default(10),
  /** jährliche Sondertilgung (am Ende jedes Darlehensjahres, nur während der Zinsbindung) */
  sondertilgungJahrCent: cent(),
  /** tilgungsfreie Anlaufzeit in Monaten (nur Zinsen) */
  tilgungsfreiMonate: z.number().int().min(0).max(120).catch(0).default(0),
  /** null = Sollzins + 1 Prozentpunkt */
  anschlusszinsBp: bpOderVorgabe(MAX_ZINS_BP),
});
export type DarlehenEingabe = z.infer<typeof darlehenEingabeSchema>;

export const kaufEingabeSchema = z.object({
  kaufpreisCent: cent(),
  /** null = Satz des Bundeslands (Tabelle `grunderwerbsteuer.ts`) */
  grunderwerbsteuerBp: bpOderVorgabe(2_000),
  notarGrundbuchBp: bp(200, 2_000),
  maklerBp: bp(0, 2_000),
  sonstigeCent: cent(),
  /** Anfangsinvestition/Renovierung (frei oder aus der Sanierungsschätzung, Paket „kauf3“; brutto) */
  investitionCent: cent(),
  /** Anteil Grund und Boden am Kaufpreis (für die Abschreibung) */
  bodenanteilBp: bp(2_000),
});
export type KaufEingabe = z.infer<typeof kaufEingabeSchema>;

export const finanzierungEingabeSchema = z.object({
  eigenkapitalCent: cent(),
  darlehen: z.array(darlehenEingabeSchema).max(MAX_DARLEHEN).catch([]).default([]),
  /** Beginn der Finanzierung „JJJJ-MM“ (erste Rate im Folgemonat); leer = Monat nach dem Stichtag */
  beginn: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .nullable()
    .catch(null)
    .default(null),
});
export type FinanzierungEingabe = z.infer<typeof finanzierungEingabeSchema>;

export const vermietungEingabeSchema = z.object({
  kaltmieteMonatCent: cent(),
  /** nicht umlagefähige Kosten im Monat (Hausgeld-Anteil, Verwaltung) */
  nichtUmlagefaehigMonatCent: cent(),
  /** Instandhaltungsrücklage in Cent je m² und Jahr */
  ruecklageQmJahrCent: z.number().int().min(0).max(100_000).catch(1_200).default(1_200),
  mietausfallBp: bp(200),
  /** jährliche Steigerung von Miete und Kosten */
  steigerungBp: bp(0, 1_000),
  /** persönlicher Grenzsteuersatz (nur am Szenario, nie an der Person) */
  grenzsteuersatzBp: bp(3_500, 6_000),
  /** null = linearer Satz aus dem Baujahr (Tabelle `afa.ts`) */
  afaBp: bpOderVorgabe(1_000),
});
export type VermietungEingabe = z.infer<typeof vermietungEingabeSchema>;

export const eigennutzungEingabeSchema = z.object({
  /** bisherige bzw. ersparte Kaltmiete (Vergleichsgröße) */
  ersparteMieteMonatCent: cent(),
  /** laufende Kosten im Monat (Hausgeld, Instandhaltung, Grundsteuer) */
  kostenMonatCent: cent(),
});
export type EigennutzungEingabe = z.infer<typeof eigennutzungEingabeSchema>;

/**
 * Angaben zur Miete im Vergleich (Paket „kauf2“): Ausnahmen der Mietpreisbremse (§ 556f, § 556e Abs. 1 BGB) und ein
 * laufendes Mietverhältnis beim Kauf (für die Kappungsgrenze). Regeln in `src/lib/mietrecht/vergleichsmiete.ts`.
 */
export const mieteEingabeSchema = z.object({
  /** Wohnung nach dem 1.10.2014 erstmals genutzt und vermietet → Mietpreisbremse gilt nicht */
  erstbezugNach2014: z.boolean().catch(false).default(false),
  /** erste Vermietung nach umfassender Modernisierung → Mietpreisbremse gilt nicht */
  umfassendModernisiert: z.boolean().catch(false).default(false),
  /** Miete des Vormieters im Monat; höher als die Grenze → zulässig (null = unbekannt) */
  vormieteMonatCent: z.number().int().min(0).max(MAX_BETRAG_CENT).nullable().catch(null).default(null),
  /** vermietet gekauft: Kappungsgrenze statt Mietpreisbremse */
  vermietetBeiKauf: z.boolean().catch(false).default(false),
  /** Kaltmiete des laufenden Mietverhältnisses beim Kauf (null = aus den Mietverhältnissen im Bestand) */
  aktuelleKaltmieteMonatCent: z.number().int().min(0).max(MAX_BETRAG_CENT).nullable().catch(null).default(null),
});
export type MieteEingabe = z.infer<typeof mieteEingabeSchema>;

export const AUFSTELLUNG_QUELLEN = ["sanierung", "hinweis"] as const;
export const AUFSTELLUNG_ZIELE = ["investition", "sonstige"] as const;
export const MAX_AUFSTELLUNG = 40;

const aufstellungSchema = z.object({
  /** sanierung: aus der Sanierungsschätzung; hinweis: Betrag aus einem Hinweis der Unterlagen (z. B. Sonderumlage) */
  quelle: z.enum(AUFSTELLUNG_QUELLEN),
  /** Anfangsinvestition oder sonstige Kosten */
  ziel: z.enum(AUFSTELLUNG_ZIELE),
  /** Bauteil-Kennung bzw. Id des Hinweises */
  schluessel: z.string().trim().min(1).max(50),
  bezeichnung: z.string().trim().min(1).max(200),
  betragCent: z.number().int().min(0).max(MAX_BETRAG_CENT),
});
export type AufstellungZeile = z.infer<typeof aufstellungSchema>;

/**
 * Sanierung im Szenario (Paket „kauf3“): übernommene Aufstellung (nachvollziehbar, welche Beträge in Investition bzw.
 * sonstige Kosten flossen), mittelfristig fällige Maßnahmen als Option für die Rücklage, Angaben zur 15-Prozent-Grenze.
 * Regeln in `anschaffungsnah.ts` und `sanierung.ts`.
 */
export const sanierungEingabeSchema = z.object({
  aufstellung: z.array(aufstellungSchema).max(MAX_AUFSTELLUNG).catch([]).default([]),
  /** Datum der letzten Übernahme aus der Schätzung (JJJJ-MM-TT) */
  uebernommenAm: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().catch(null).default(null),
  /** mittelfristig fällige Maßnahmen im Sondereigentum (gewählter Ansatz) */
  mittelfristigCent: cent(),
  /** mittelfristige Maßnahmen über 10 Jahre in die Rücklage (bzw. bei Eigennutzung in die laufenden Kosten) */
  mittelfristigInRuecklage: z.boolean().catch(false).default(false),
  /** Gemeinschaftseigentum (Rücklage/Sonderumlage der WEG), nur zur Anzeige */
  gemeinschaftSofortCent: cent(),
  gemeinschaftMittelfristigCent: cent(),
  /** weitere geplante Instandsetzung in den Jahren 2 und 3 nach dem Kauf (für die 15-Prozent-Grenze) */
  weitereDreiJahreCent: cent(),
  /** Beträge sind netto (ohne Umsatzsteuer); sonst gilt netto = brutto / 1,19 */
  betraegeNetto: z.boolean().catch(false).default(false),
  /** Erhaltungsaufwand (unter der Grenze) im ersten Jahr steuerlich abziehen */
  erhaltungImErstenJahr: z.boolean().catch(false).default(false),
});
export type SanierungEingabe = z.infer<typeof sanierungEingabeSchema>;

export const eingabenSchema = z.object({
  version: z.literal(EINGABEN_VERSION).catch(EINGABEN_VERSION).default(EINGABEN_VERSION),
  kauf: kaufEingabeSchema.catch(() => kaufEingabeSchema.parse({})).default(() => kaufEingabeSchema.parse({})),
  finanzierung: finanzierungEingabeSchema
    .catch(() => finanzierungEingabeSchema.parse({}))
    .default(() => finanzierungEingabeSchema.parse({})),
  vermietung: vermietungEingabeSchema.catch(() => vermietungEingabeSchema.parse({})).default(() => vermietungEingabeSchema.parse({})),
  eigennutzung: eigennutzungEingabeSchema
    .catch(() => eigennutzungEingabeSchema.parse({}))
    .default(() => eigennutzungEingabeSchema.parse({})),
  miete: mieteEingabeSchema.catch(() => mieteEingabeSchema.parse({})).default(() => mieteEingabeSchema.parse({})),
  sanierung: sanierungEingabeSchema.catch(() => sanierungEingabeSchema.parse({})).default(() => sanierungEingabeSchema.parse({})),
});
export type Eingaben = z.infer<typeof eingabenSchema>;

/**
 * Strenge Prüfung beim Speichern (Dienst): falsche Werte werden abgelehnt statt still ersetzt. Gleiche Felder wie
 * `eingabenSchema`, aber ohne `catch`.
 */
export const eingabenStrengSchema = z.object({
  version: z.literal(EINGABEN_VERSION).optional(),
  kauf: z
    .object({
      kaufpreisCent: z.number().int().min(0).max(MAX_BETRAG_CENT),
      grunderwerbsteuerBp: z.number().int().min(0).max(2_000).nullable(),
      notarGrundbuchBp: z.number().int().min(0).max(2_000),
      maklerBp: z.number().int().min(0).max(2_000),
      sonstigeCent: z.number().int().min(0).max(MAX_BETRAG_CENT),
      investitionCent: z.number().int().min(0).max(MAX_BETRAG_CENT),
      bodenanteilBp: z.number().int().min(0).max(10_000),
    })
    .partial()
    .strict()
    .optional(),
  finanzierung: z
    .object({
      eigenkapitalCent: z.number().int().min(0).max(MAX_BETRAG_CENT),
      darlehen: z
        .array(
          z
            .object({
              name: z.string().trim().max(100),
              betragCent: z.number().int().min(0).max(MAX_BETRAG_CENT),
              sollzinsBp: z.number().int().min(0).max(MAX_ZINS_BP),
              tilgungsart: z.enum(TILGUNGSARTEN),
              anfTilgungBp: z.number().int().min(0).max(MAX_ZINS_BP),
              rateCent: z.number().int().min(0).max(MAX_BETRAG_CENT),
              zinsbindungJahre: z.number().int().min(1).max(40),
              sondertilgungJahrCent: z.number().int().min(0).max(MAX_BETRAG_CENT),
              tilgungsfreiMonate: z.number().int().min(0).max(120),
              anschlusszinsBp: z.number().int().min(0).max(MAX_ZINS_BP).nullable(),
            })
            .partial()
            .strict(),
        )
        .max(MAX_DARLEHEN, `Höchstens ${MAX_DARLEHEN} Darlehen.`),
      beginn: z
        .string()
        .regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Format JJJJ-MM.")
        .nullable(),
    })
    .partial()
    .strict()
    .optional(),
  vermietung: z
    .object({
      kaltmieteMonatCent: z.number().int().min(0).max(MAX_BETRAG_CENT),
      nichtUmlagefaehigMonatCent: z.number().int().min(0).max(MAX_BETRAG_CENT),
      ruecklageQmJahrCent: z.number().int().min(0).max(100_000),
      mietausfallBp: z.number().int().min(0).max(10_000),
      steigerungBp: z.number().int().min(0).max(1_000),
      grenzsteuersatzBp: z.number().int().min(0).max(6_000),
      afaBp: z.number().int().min(0).max(1_000).nullable(),
    })
    .partial()
    .strict()
    .optional(),
  eigennutzung: z
    .object({
      ersparteMieteMonatCent: z.number().int().min(0).max(MAX_BETRAG_CENT),
      kostenMonatCent: z.number().int().min(0).max(MAX_BETRAG_CENT),
    })
    .partial()
    .strict()
    .optional(),
  miete: z
    .object({
      erstbezugNach2014: z.boolean(),
      umfassendModernisiert: z.boolean(),
      vormieteMonatCent: z.number().int().min(0).max(MAX_BETRAG_CENT).nullable(),
      vermietetBeiKauf: z.boolean(),
      aktuelleKaltmieteMonatCent: z.number().int().min(0).max(MAX_BETRAG_CENT).nullable(),
    })
    .partial()
    .strict()
    .optional(),
  sanierung: z
    .object({
      aufstellung: z.array(aufstellungSchema.strict()).max(MAX_AUFSTELLUNG, `Höchstens ${MAX_AUFSTELLUNG} Zeilen.`),
      uebernommenAm: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format JJJJ-MM-TT.").nullable(),
      mittelfristigCent: z.number().int().min(0).max(MAX_BETRAG_CENT),
      mittelfristigInRuecklage: z.boolean(),
      gemeinschaftSofortCent: z.number().int().min(0).max(MAX_BETRAG_CENT),
      gemeinschaftMittelfristigCent: z.number().int().min(0).max(MAX_BETRAG_CENT),
      weitereDreiJahreCent: z.number().int().min(0).max(MAX_BETRAG_CENT),
      betraegeNetto: z.boolean(),
      erhaltungImErstenJahr: z.boolean(),
    })
    .partial()
    .strict()
    .optional(),
});

/** Liest gespeicherte (auch ältere oder beschädigte) Eingaben; fehlende oder ungültige Felder bekommen die Vorgabe. */
export function leseEingaben(roh: unknown): Eingaben {
  const objekt = roh !== null && typeof roh === "object" && !Array.isArray(roh) ? roh : {};
  return eingabenSchema.parse(objekt);
}


export type TeilEingaben = z.output<typeof eingabenStrengSchema>;

/**
 * Neue Eingaben über die gespeicherten legen: je Block (kauf, finanzierung …) werden die genannten Felder ersetzt,
 * die Liste der Darlehen als Ganzes (je Darlehen fehlende Felder mit Vorgaben).
 */
export function fuegeEingabenZusammen(alt: Eingaben, neu: TeilEingaben | undefined): Eingaben {
  if (!neu) return alt;
  return leseEingaben({
    kauf: { ...alt.kauf, ...neu.kauf },
    finanzierung: { ...alt.finanzierung, ...neu.finanzierung },
    vermietung: { ...alt.vermietung, ...neu.vermietung },
    eigennutzung: { ...alt.eigennutzung, ...neu.eigennutzung },
    miete: { ...alt.miete, ...neu.miete },
    sanierung: { ...alt.sanierung, ...neu.sanierung },
  });
}

/** Vorgabe für ein neues Darlehen. */
export function neuesDarlehen(teil: Partial<DarlehenEingabe> = {}): DarlehenEingabe {
  return darlehenEingabeSchema.parse(teil);
}

/** Rahmen aus dem Wohnobjekt (nicht im Szenario gespeichert, beim Rechnen mitgegeben). */
export interface ObjektRahmen {
  /** Summe der Wohnflächen der Einheiten in Hundertstel m² (12.345 = 123,45 m²); null = unbekannt */
  wohnflaecheHundertstelQm: number | null;
  baujahr: number | null;
  /** Kürzel des Bundeslands (siehe `grunderwerbsteuer.ts`), null = unbekannt */
  bundesland: string | null;
  /** Paket „kauf2“: ortsübliche Vergleichsmiete je m² (Objekt, sonst erste Einheit mit eigener Angabe) */
  vergleichsmiete?: { vonCent: number; bisCent: number; mittelCent: number | null } | null;
  /** Mietpreisbremse gilt laut Objekt (§ 556d BGB) */
  mietpreisbremse?: boolean;
  /** abgesenkte Kappungsgrenze 15 % */
  kappung15?: boolean;
  /** Kaltmiete der laufenden Mietverhältnisse im Monat (Bestand), null = keine */
  laufendeKaltmieteCent?: number | null;
}

export const SZENARIO_NUTZUNGEN = ["VERMIETUNG", "EIGENNUTZUNG"] as const;
export type SzenarioNutzung = (typeof SZENARIO_NUTZUNGEN)[number];
