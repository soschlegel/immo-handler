// Zod-Schemata der Interessenten (Paket „interessenten“): Verwaltung und öffentliche Formulare je Phase. Eingaben als Texte
// (Formular bzw. REST/MCP nach Umsetzung). Unbekannte Felder (untergeschobene Ids, Stand …) fallen weg.

import { z } from "zod";
import { datumZuEingabe } from "@/lib/datum";
import type { AngabenAnmietung, AngabenBesichtigung, AngabenEntscheidung } from "@/lib/interessenten/angaben";
import { BEENDET, INTERESSENT_STAENDE, LINK_TAGE_MAX, LINK_TAGE_VORGABE, MAX_PERSONEN, NACHWEIS_WAHL, PRUEFDATEN_WOCHEN_MAX } from "@/lib/interessenten/arten";
import type { LinkEinstellungen } from "@/lib/interessenten/link";
import { MAX_PERSONEN as MAX_PERSONEN_VERTRAG } from "@/lib/mietvertrag/angaben";
import { UHRZEIT } from "@/lib/schaeden/regeln";
import { datumOpt, datumPflicht, euroOpt, ganzzahlOpt, ibanOpt, jaNeinOpt, optEmail, optText, pflichtText } from "./schemata";

const uhrzeitOpt = () => optText(5).refine((w) => w === null || UHRZEIT.test(w), "Bitte eine Uhrzeit wie 17:30 angeben.");
const vorname = () => pflichtText("Bitte den Vornamen angeben.", 100);
const name = () => pflichtText("Bitte den Namen angeben.", 100);
const anredeOpt = () => z.preprocess((w) => (w === "" || w === undefined ? null : w), z.enum(["HERR", "FRAU"], { error: "Bitte Herr, Frau oder keine Angabe wählen." }).nullable());
/** Geburtsdatum: in der Vergangenheit, nicht vor 1900 */
const geburtsdatumOpt = () =>
  datumOpt().refine((d) => d === null || (d.getTime() < Date.now() && d.getUTCFullYear() >= 1900), "Bitte ein gültiges Geburtsdatum angeben.");
/** Ja/nein-Antwort; ohne Antwort null */
const antwort = () => jaNeinOpt().transform((w) => w ?? null);
const personenzahl = (min: number) => ganzzahlOpt(min, 20, `Bitte eine Zahl von ${min} bis 20 angeben.`);
const personen = <S extends z.ZodType>(schema: S) =>
  z
    .array(schema, { error: "Mindestens eine Person ist nötig." })
    .min(1, "Mindestens eine Person ist nötig.")
    .max(MAX_PERSONEN, `Höchstens ${MAX_PERSONEN} künftige Vertragspartner.`);

const vertragsPerson = z.object({
  anrede: anredeOpt(),
  vorname: vorname(),
  name: name(),
  geburtsdatum: geburtsdatumOpt(),
  anschrift: optText(300),
  telefon: optText(50),
  email: optEmail(),
});

/** Stammdaten eines Interessenten (Verwaltung). */
export const interessentSchema = z.object({
  personen: personen(vertragsPerson),
  erwachsene: personenzahl(1),
  kinder: personenzahl(0),
  notiz: optText(4000),
  iban: ibanOpt(),
  kontoinhaber: optText(200),
  notfallName: optText(200),
  notfallTelefon: optText(50),
  notfallBeziehung: optText(100),
  /** Eine öffentliche Stelle zahlt die Miete; fehlt = unverändert */
  amtZahlt: jaNeinOpt(),
});
export type InteressentDaten = z.output<typeof interessentSchema>;

/**
 * Dialog „Vertragsentwurf erzeugen“ (Paket „vertragrest“): die Personenzahl des Interessenten, dort gleich änderbar. Fehlen die Felder, bleibt sie.
 * Zusammen höchstens so viele, wie der Vertrag nennen kann.
 */
export const vertragsentwurfSchema = z
  .object({ haushaltsstromCent: z.coerce.number().int().optional(), erwachsene: personenzahl(1).optional(), kinder: personenzahl(0).optional() })
  .superRefine((d, ctx) => {
    if (d.kinder && d.erwachsene === null) ctx.addIssue({ code: "custom", path: ["erwachsene"], message: "Bitte auch die Zahl der Erwachsenen angeben." });
    if ((d.erwachsene ?? 0) + (d.kinder ?? 0) > MAX_PERSONEN_VERTRAG) ctx.addIssue({ code: "custom", path: ["kinder"], message: `Zusammen höchstens ${MAX_PERSONEN_VERTRAG} Personen.` });
  });

/** Stand mit Eintrag im Verlauf; Tag und Uhrzeit nur bei „Besichtigung geplant“. */
export const standSchema = z
  .object({
    stand: z.preprocess((w) => (w === "" || w === undefined ? null : w), z.enum(INTERESSENT_STAENDE, { error: `Bitte einen Stand wählen: ${INTERESSENT_STAENDE.join(", ")}.` }).nullable()),
    verlaufNotiz: optText(2000),
    besichtigungAm: datumOpt(),
    besichtigungUm: uhrzeitOpt(),
  })
  .superRefine((d, ctx) => {
    if (d.stand === "BESICHTIGUNG_GEPLANT" && !d.besichtigungAm) ctx.addIssue({ code: "custom", path: ["besichtigungAm"], message: "Bitte den Tag der Besichtigung angeben." });
  });

export const OFFENE_STAENDE = INTERESSENT_STAENDE.filter((s) => !(BEENDET as readonly string[]).includes(s));

/** Stand schon beim Anlegen (nur offene); fehlt = „Anfrage“ */
export const anlageStandSchema = z
  .object({
    stand: z.preprocess((w) => (w === "" || w === undefined ? "ANFRAGE" : w), z.enum(INTERESSENT_STAENDE).refine((s) => OFFENE_STAENDE.includes(s), `Bitte einen offenen Stand wählen: ${OFFENE_STAENDE.join(", ")}.`)),
    besichtigungAm: datumOpt(),
    besichtigungUm: uhrzeitOpt(),
  })
  .superRefine((d, ctx) => {
    if (d.stand === "BESICHTIGUNG_GEPLANT" && !d.besichtigungAm) ctx.addIssue({ code: "custom", path: ["besichtigungAm"], message: "Bitte den Tag der Besichtigung angeben." });
  });

export const linkSchema = z.object({
  tage: ganzzahlOpt(1, LINK_TAGE_MAX, `Bitte 1 bis ${LINK_TAGE_MAX} Tage angeben.`).transform((w) => w ?? LINK_TAGE_VORGABE),
  anschrift: jaNeinOpt().transform(Boolean),
  zimmer: jaNeinOpt().transform(Boolean),
  flaeche: jaNeinOpt().transform(Boolean),
  kaltmiete: euroOpt(),
  nebenkosten: euroOpt(),
  tiereErlaubt: jaNeinOpt().transform(Boolean),
  einkommenArt: z.enum(["BETRAG", "SCHWELLE"], { error: "Bitte wählen, wie nach dem Einkommen gefragt wird." }).optional(),
  schwelle: euroOpt(),
  oeffentlicheStelle: jaNeinOpt().transform(Boolean),
  mitPin: jaNeinOpt().transform(Boolean),
});

export const fristSchema = z.object({ loeschenAb: datumPflicht("Bitte den Tag angeben.") });
export const uebernahmeZusatzSchema = z.object({
  iban: ibanOpt(),
  kontoinhaber: optText(200),
  notfallName: optText(200),
  notfallTelefon: optText(50),
  notfallBeziehung: optText(100),
  pruefdatenWochen: ganzzahlOpt(0, PRUEFDATEN_WOCHEN_MAX, `Bitte 0 bis ${PRUEFDATEN_WOCHEN_MAX} Wochen angeben.`),
  wgbAufgabe: jaNeinOpt(),
  /** Kennzeichen des gezeigten Stands (Eingaben und Nachweise); fehlt = nicht verglichen */
  gezeigt: z.string().max(5000).optional(),
  /** letztes Mietangebot als Dokument ans Mietverhältnis (Paket „neuvermietung“); fehlt = übernehmen */
  mietangebot: z.enum(["UEBERNEHMEN", "NICHT"], { error: "Bitte wählen, was mit dem Mietangebot geschieht." }).default("UEBERNEHMEN"),
  /** je Nachweis: JAHR (ein Jahr nach Mietbeginn), DATUM, OHNE (ohne Frist) oder NICHT (bleibt am Interessenten); nicht genannte wie JAHR */
  nachweise: z
    .array(z.object({ id: z.string().max(50), wahl: z.enum(NACHWEIS_WAHL, { error: "Bitte wählen, was mit dem Nachweis geschieht." }).default("JAHR"), loeschenAb: datumOpt() }))
    .max(200)
    .default([])
    .superRefine((liste, ctx) => liste.forEach((x, i) => x.wahl === "DATUM" && !x.loeschenAb && ctx.addIssue({ code: "custom", path: [i, "loeschenAb"], message: "Bitte den Tag angeben." }))),
});

// --- öffentliche Formulare ---------------------------------------------------------------------------------------

export const besichtigungSchema = z
  .object({ vorname: vorname(), name: name(), anschrift: optText(300), telefon: optText(50), email: optEmail(), wunschtermine: optText(300) })
  .superRefine((d, ctx) => {
    if (!d.anschrift && !d.telefon && !d.email) ctx.addIssue({ code: "custom", path: ["telefon"], message: "Bitte mindestens eine Kontaktangabe eintragen: Telefon, E-Mail oder Anschrift." });
  })
  .transform((d): AngabenBesichtigung => d);

/** Fragen, die der Link nicht stellt, werden auch dann verworfen, wenn jemand sie mitschickt. */
export function anmietungSchema(e: LinkEinstellungen) {
  return z
    .object({
      personen: personen(z.object({ vorname: vorname(), name: name(), beruf: optText(150), arbeitgeber: optText(200), einkommen: euroOpt() })),
      erwachsene: personenzahl(1),
      kinder: personenzahl(0),
      oeffentlicheStelle: antwort(),
      schwelleErreicht: antwort(),
      haustiere: antwort(),
      haustiereWelche: optText(200),
      insolvenz: antwort(),
      raeumungstitel: antwort(),
    })
    .transform((d): AngabenAnmietung => {
      const einkommen = d.oeffentlicheStelle !== true;
      const schwelle = einkommen && e.einkommenArt === "SCHWELLE" && e.schwelleCent !== null;
      return {
        personen: d.personen.map(({ einkommen: betrag, ...p }) => ({ ...p, einkommenCent: einkommen && e.einkommenArt === "BETRAG" ? betrag : null })),
        erwachsene: d.erwachsene,
        kinder: d.kinder,
        oeffentlicheStelle: d.oeffentlicheStelle,
        schwelleErreicht: schwelle ? d.schwelleErreicht : null,
        schwelleCent: schwelle && d.schwelleErreicht !== null ? e.schwelleCent : null,
        haustiere: e.haustiereFragen ? d.haustiere : null,
        haustiereWelche: e.haustiereFragen && d.haustiere ? d.haustiereWelche : null,
        insolvenz: d.insolvenz,
        raeumungstitel: d.raeumungstitel,
      };
    });
}

export const entscheidungSchema = z
  .object({
    verzugZweiMonate: antwort(),
    verzugLaenger: antwort(),
    kuendigung: antwort(),
    kuendigungWelche: optText(500),
    gruende: optText(1000),
    personen: personen(vertragsPerson),
    iban: ibanOpt(),
    kontoinhaber: optText(200),
    notfallName: optText(200),
    notfallTelefon: optText(50),
    notfallBeziehung: optText(100),
  })
  .transform((d): AngabenEntscheidung => ({
    ...d,
    kuendigungWelche: d.kuendigung ? d.kuendigungWelche : null,
    gruende: d.verzugZweiMonate || d.verzugLaenger || d.kuendigung ? d.gruende : null,
    personen: d.personen.map((p) => ({ ...p, geburtsdatum: p.geburtsdatum ? datumZuEingabe(p.geburtsdatum) : null })),
  }));
