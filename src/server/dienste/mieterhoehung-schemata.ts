// Eingaben der Mieterhöhung (Paket „mieterhoehung“): reine Prüfung (zod) für mietanpassung.ts und mieterhoehungen.ts.

import { z } from "zod";
import { VERSAND_WEGE } from "@/lib/mahnwesen/regeln";
import { BEGRUENDUNGEN, MIETANPASSUNG_ARTEN } from "@/lib/mieterhoehung/arten";
import { leseIndexwert, leseMonat } from "@/lib/mieterhoehung/indexmiete";
import { MAX_STAFFELN } from "@/lib/mieterhoehung/staffel";
import { datumOpt, datumPflicht, dezimalOpt, euroOpt, euroPflicht, ganzzahlOpt, jaNeinOpt, optText } from "./schemata";

const MELDUNG_INDEX_VOLLSTAENDIG = "Bitte Monat, Wert und Basisjahr zusammen angeben (oder alle drei leer lassen).";

/** „2026-05“, „05.2026“ → Monatserster; leer = null. */
function monatOpt() {
  return optText(20).transform((s, ctx) => {
    if (s === null) return null;
    const d = leseMonat(s);
    if (d) return d;
    ctx.addIssue({ code: "custom", message: "Bitte den Monat wie 05.2026 angeben." });
    return z.NEVER;
  });
}

/** „124,8“ → Zehntel; leer = null. */
function indexwertOpt() {
  return optText(10).transform((s, ctx) => {
    if (s === null) return null;
    const w = leseIndexwert(s);
    if (w) return w;
    ctx.addIssue({ code: "custom", message: "Bitte den Indexwert wie 124,8 angeben (eine Nachkommastelle)." });
    return z.NEVER;
  });
}

const basisjahrOpt = () => ganzzahlOpt(1950, 2100, "Bitte das Basisjahr wie 2020 angeben.");

export const mietanpassungSchema = z
  .object({
    art: z.enum(MIETANPASSUNG_ARTEN, { error: "Bitte Vergleichsmiete, Indexmiete oder Staffelmiete wählen." }),
    indexMonat: monatOpt(),
    indexWert: indexwertOpt(),
    indexBasisjahr: basisjahrOpt(),
  })
  .superRefine((d, ctx) => {
    if (d.art !== "INDEXMIETE") return;
    const teile = { indexMonat: d.indexMonat, indexWert: d.indexWert, indexBasisjahr: d.indexBasisjahr };
    if (Object.values(teile).every((w) => w === null)) return;
    for (const [feld, wert] of Object.entries(teile)) if (wert === null) ctx.addIssue({ code: "custom", path: [feld], message: MELDUNG_INDEX_VOLLSTAENDIG });
  });

export const staffelnSchema = z.object({
  staffeln: z
    .array(z.object({ gueltigAb: datumOpt(), kaltmiete: euroOpt() }), { error: "Bitte mindestens eine Staffel angeben." })
    .max(MAX_STAFFELN, `Höchstens ${MAX_STAFFELN} Staffeln auf einmal.`)
    // Ganz leere Zeilen zählen nicht.
    .transform((zeilen) => zeilen.filter((z) => z.gueltigAb !== null || z.kaltmiete !== null))
    .refine((zeilen) => zeilen.length > 0, "Bitte mindestens eine Staffel angeben."),
});

export const daempfungSchema = z.object({ daempfungAb: datumOpt() });

/** Indexstände an den Jahrestagen, wenn die Dämpfung gilt und mehr als zwölf Monate dazwischenliegen (Regel 7 in indexmiete.ts) */
const zwischenwerte = () =>
  z
    .array(z.object({ monat: monatOpt(), wert: indexwertOpt() }))
    .max(100)
    .default([])
    .transform((l) => l.flatMap((x) => (x.monat && x.wert ? [{ monat: x.monat, wertZehntel: x.wert }] : [])));

export const pruefSchema = z.object({
  zugang: datumOpt(),
  neueMiete: euroOpt(),
  indexMonat: monatOpt(),
  indexWert: indexwertOpt(),
  indexBasisjahr: basisjahrOpt(),
  indexZwischenwerte: zwischenwerte(),
});

const wohnungSchema = z.object({ anschrift: optText(200), flaeche: dezimalOpt(2, 10_000), mieteJeQm: euroOpt() });

export const verlangenSchema = z
  .object({
    datum: datumOpt(),
    zugang: datumOpt(),
    neueMiete: euroPflicht("Bitte die neue Kaltmiete angeben."),
    begruendung: z.enum(BEGRUENDUNGEN, { error: "Bitte wählen, womit Sie die Erhöhung begründen." }),
    einordnung: optText(1000),
    qualifizierteAngaben: optText(1000),
    vergleichswohnungen: z.array(wohnungSchema).max(3).optional(),
    zusatz: optText(1000),
  })
  .superRefine((d, ctx) => {
    if (d.begruendung !== "VERGLEICHSWOHNUNGEN") return;
    for (let i = 0; i < 3; i++) {
      const w = d.vergleichswohnungen?.[i];
      const feld = (name: string, message: string) => ctx.addIssue({ code: "custom", path: ["vergleichswohnungen", i, name], message });
      if (!w?.anschrift) feld("anschrift", "Bitte Anschrift und Lage angeben.");
      if (!w?.flaeche || Number(w.flaeche) <= 0) feld("flaeche", "Bitte die Fläche angeben.");
      if (!w?.mieteJeQm) feld("mieteJeQm", "Bitte die Kaltmiete je m² angeben.");
    }
  });

export const indexerklaerungSchema = z.object({
  datum: datumOpt(),
  zugang: datumOpt(),
  indexMonat: monatOpt().refine((w) => w !== null, "Bitte den neuen Indexmonat angeben."),
  indexWert: indexwertOpt().refine((w) => w !== null, "Bitte den neuen Indexwert angeben."),
  indexBasisjahr: basisjahrOpt().refine((w) => w !== null, "Bitte das Basisjahr angeben."),
  indexZwischenwerte: zwischenwerte(),
  zusatz: optText(1000),
});

export const erhoehungVersandSchema = z.object({
  versendetAm: datumPflicht("Bitte das Datum des Versands angeben."),
  versandWeg: z.enum(VERSAND_WEGE, { error: "Bitte den Weg wählen: Post, E-Mail oder persönlich." }),
  /** tatsächlicher Zugang, wenn bekannt */
  zugangAm: datumOpt(),
});

export const uebernahmeSchema = z.object({
  /** Tag der Zustimmung (nur Verlangen; bei Index heute) */
  zustimmungAm: datumOpt(),
  gueltigAb: datumPflicht("Bitte angeben, ab wann die neue Miete gilt."),
  kaltmiete: euroPflicht("Bitte die neue Kaltmiete angeben."),
  /** nein: nur das Ergebnis festhalten (die Stufe ist schon von Hand angelegt) */
  stufeAnlegen: jaNeinOpt(),
});

export const erhoehungErgebnisSchema = z.object({
  ergebnis: z.enum(["ABGELEHNT", "ZURUECKGEZOGEN"], { error: "Bitte abgelehnt oder zurückgezogen wählen." }),
  datum: datumPflicht("Bitte das Datum angeben."),
});
