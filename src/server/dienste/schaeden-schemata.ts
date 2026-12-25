// Zod-Schemata der Schäden (Paket „schaeden“). Eingaben als Texte (Formular bzw. REST/MCP nach Umsetzung), Ausgaben mit den
// Prisma-Feldnamen. Der Ort wird beim Anlegen getrennt gelesen (finanz-ort.ts) und ist danach fest.

import { z } from "zod";
import {
  DRINGLICHKEITEN,
  KOSTENTRAEGER,
  MAX_BESCHREIBUNG,
  MAX_TITEL,
  SCHADEN_KATEGORIEN,
  SCHADEN_MELDER,
  SCHADEN_STATUS,
  VERSICHERUNG_STATUS,
} from "@/lib/schaeden/arten";
import { UHRZEIT, zeitfensterFehler } from "@/lib/schaeden/regeln";
import { datumOpt, euroOpt, optText, pflichtText } from "./schemata";

const wahl = <T extends readonly [string, ...string[]]>(werte: T, was: string) => z.enum(werte, { error: `Bitte ${was} wählen: ${werte.join(", ")}.` });
/** leer = nicht angegeben */
const wahlOpt = <T extends readonly [string, ...string[]]>(werte: T, was: string) =>
  z.preprocess((w) => (w === "" || w === undefined ? null : w), wahl(werte, was).nullable());
/** Zeilenenden vereinheitlichen, damit ein Formular (CRLF) nicht als Änderung zählt */
const zeilen = (w: string | null) => w?.replace(/\r\n?/g, "\n") ?? null;
const uhrzeitOpt = () => optText(5).refine((w) => w === null || UHRZEIT.test(w), "Bitte eine Uhrzeit wie 08:30 angeben.");

export const schadenSchema = z.object({
  titel: pflichtText("Bitte kurz angeben, was beschädigt ist.", MAX_TITEL),
  beschreibung: optText(MAX_BESCHREIBUNG).transform(zeilen),
  raum: optText(100),
  /** leer = heute beim Anlegen, beim Ändern bleibt der gespeicherte Tag */
  gemeldetAm: datumOpt(),
  gemeldetVon: wahl(SCHADEN_MELDER, "aus, wer gemeldet hat,").default("VERMIETER"),
  dringlichkeit: wahl(DRINGLICHKEITEN, "eine Dringlichkeit").default("NORMAL"),
  kategorie: wahl(SCHADEN_KATEGORIEN, "eine Kategorie").default("SONSTIGES"),
  mietverhaeltnisId: optText(50),
});

export const vorgangSchema = z
  .object({
    /** Kontakt am Wohnobjekt oder allgemein; „neu“ = aus den Feldern unten anlegen */
    kontaktId: optText(50),
    neuName: optText(200),
    neuFirma: optText(200),
    neuTelefon: optText(50),
    neuAnschrift: optText(500),
    beauftragtAm: datumOpt(),
    terminAm: datumOpt(),
    terminVon: uhrzeitOpt(),
    terminBis: uhrzeitOpt(),
    kostenschaetzung: euroOpt(),
    /** leer = Status bleibt */
    status: wahlOpt(SCHADEN_STATUS, "einen Status"),
  })
  .superRefine((v, ctx) => {
    for (const [feld, meldung] of Object.entries(zeitfensterFehler(v))) ctx.addIssue({ code: "custom", path: [feld], message: meldung });
    if (v.kontaktId === "neu" && !v.neuName && !v.neuFirma) ctx.addIssue({ code: "custom", path: ["neuFirma"], message: "Bitte Firma oder Name des Handwerkers angeben." });
  });

export const kostentraegerSchema = z.object({
  kostentraeger: wahl(KOSTENTRAEGER, "einen Kostenträger"),
  kostentraegerNotiz: optText(2000).transform(zeilen),
  /** Vormerkung, nur bei „Mieter“ und „geteilt“ */
  forderung: euroOpt(),
  forderungNotiz: optText(1000).transform(zeilen),
});

export const versicherungSchema = z
  .object({
    /** leer = kein Versicherungsfall; die übrigen Angaben entfallen dann */
    versicherungStatus: wahlOpt(VERSICHERUNG_STATUS, "einen Stand"),
    versicherungVertragId: optText(50),
    versicherungName: optText(200),
    schadennummer: optText(100),
    versicherungGemeldetAm: datumOpt(),
    erstattungErwartet: euroOpt(),
  })
  .transform((v) => (v.versicherungStatus ? v : { ...v, versicherungVertragId: null, versicherungName: null, schadennummer: null, versicherungGemeldetAm: null, erstattungErwartet: null }));

export const verlaufSchema = z.object({
  /** leer = Status bleibt */
  status: wahlOpt(SCHADEN_STATUS, "einen Status"),
  /** intern, der Mieter sieht sie nie */
  notiz: optText(4000).transform(zeilen),
  /** sieht der Mieter im Mieterbereich (nur bei Meldungen von dort, nur aus der Web-Oberfläche) */
  mitteilung: optText(2000).transform(zeilen),
});

/** Meldung im Mieterbereich: nur diese Felder nimmt der Dienst an. */
export const meldungSchema = z.object({
  titel: pflichtText("Bitte kurz angeben, was beschädigt ist.", MAX_TITEL),
  beschreibung: pflichtText("Bitte beschreiben, was passiert ist oder nicht funktioniert.", MAX_BESCHREIBUNG).transform((w) => zeilen(w) as string),
  raum: optText(100),
  dringlichkeit: wahl(DRINGLICHKEITEN, "eine Dringlichkeit").default("NORMAL"),
});

export const ergaenzungSchema = z.object({ text: optText(MAX_BESCHREIBUNG).transform(zeilen) });

export type SchadenDaten = z.output<typeof schadenSchema>;
export type VorgangDaten = z.output<typeof vorgangSchema>;
export type VerlaufDaten = z.output<typeof verlaufSchema>;
