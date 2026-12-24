// Angaben eines Aufhebungsvertrags (Paket „kuendigung“). Reine Funktionen, auch im Browser nutzbar.
//
// Gespeichert werden die Eingaben wie im Formular (Beträge „1.234,56“, Datum „JJJJ-MM-TT“); so lässt sich auch ein
// unfertiger Entwurf sichern. Die Struktur ist bewusst flach: Feldnamen = Namen im Formular (`vermieter.0.name`).
//
// Regeln:
// 1. Unlesbare Eingaben (Betrag, Datum) verhindern schon das Speichern, fehlende Pflichtangaben erst das Erzeugen.
// 2. Die Rückgabe darf vor dem Ende liegen, aber nicht danach.
// 3. Ausgleichszahlung nur, wenn gewählt ist, wer sie bekommt; dann sind Betrag (über 0) und Fälligkeit Pflicht.

import { z } from "zod";
import { datumZuEingabe, leseDatum } from "@/lib/datum";
import { leseEuro } from "@/lib/geld";
import type { EinheitArt } from "@/lib/nutzung";

export const AUSGLEICH = ["KEINER", "MIETER", "VERMIETER"] as const;

const text = (max: number) => z.string().max(max, `Höchstens ${max} Zeichen.`).default("");

export const aufhebungSchema = z.object({
  version: z.literal(1).default(1),
  vermieter: z.array(z.object({ name: text(200), anschrift: text(500), vertreter: text(200) })).max(20).default([]),
  mieter: z.array(z.object({ name: text(200) })).max(20).default([]),
  art: z.enum(["WOHNUNG", "HAUS", "STELLPLATZ"]).catch("WOHNUNG").default("WOHNUNG"),
  bezeichnung: text(100),
  strasse: text(200),
  plz: text(10),
  ort: text(200),
  mietvertragVom: text(20),
  mietbeginn: text(20),
  ende: text(20),
  rueckgabeAm: text(20),
  /** wer die Ausgleichszahlung bekommt */
  ausgleich: z.enum(AUSGLEICH).catch("KEINER").default("KEINER"),
  ausgleichBetrag: text(30),
  ausgleichFaelligAm: text(20),
  einbauten: text(3000),
  sonstiges: text(5000),
  abschlussOrt: text(200),
  abschlussDatum: text(20),
});
export type Aufhebungsangaben = z.output<typeof aufhebungSchema>;

export function leseAufhebung(json: unknown): Aufhebungsangaben {
  return aufhebungSchema.parse(json ?? {});
}

export interface Aufhebungswerte {
  mietvertragVom: Date | null;
  mietbeginn: Date | null;
  ende: Date | null;
  rueckgabeAm: Date | null;
  ausgleichCent: number | null;
  ausgleichFaelligAm: Date | null;
  abschlussDatum: Date | null;
}

const DATUM_FELDER = ["mietvertragVom", "mietbeginn", "ende", "rueckgabeAm", "ausgleichFaelligAm", "abschlussDatum"] as const;

/** Gelesene Werte und Fehler unlesbarer Eingaben je Feld (Regel 1). */
export function aufhebungWerte(a: Aufhebungsangaben): { werte: Aufhebungswerte; fehler: Record<string, string> } {
  const fehler: Record<string, string> = {};
  const tage = {} as Record<(typeof DATUM_FELDER)[number], Date | null>;
  for (const f of DATUM_FELDER) {
    tage[f] = a[f].trim() ? leseDatum(a[f]) : null;
    if (a[f].trim() && !tage[f]) fehler[f] = "Bitte ein gültiges Datum angeben.";
  }
  const { ausgleichFaelligAm, ...rest } = tage;
  const mitAusgleich = a.ausgleich !== "KEINER";
  const ausgleichCent = mitAusgleich && a.ausgleichBetrag.trim() ? leseEuro(a.ausgleichBetrag) : null;
  if (mitAusgleich && a.ausgleichBetrag.trim() && ausgleichCent === null) fehler.ausgleichBetrag = "Bitte einen Betrag wie 850 oder 1.234,56 angeben.";
  return { werte: { ...rest, ausgleichCent, ausgleichFaelligAm: mitAusgleich ? ausgleichFaelligAm : null }, fehler };
}

/** Alles, was dem Erzeugen im Weg steht, je Feld (Regeln 1–3). */
export function pruefeAufhebung(a: Aufhebungsangaben): Record<string, string> {
  const { werte: w, fehler } = aufhebungWerte(a);
  const f = { ...fehler };
  const pflicht = (feld: string, da: unknown) => {
    if (!da || (typeof da === "string" && !da.trim())) f[feld] ??= "Bitte angeben.";
  };
  if (a.vermieter.length === 0) f.vermieter = "Bitte mindestens einen Vermieter angeben.";
  a.vermieter.forEach((v, i) => {
    pflicht(`vermieter.${i}.name`, v.name);
    pflicht(`vermieter.${i}.anschrift`, v.anschrift);
  });
  if (a.mieter.length === 0) f.mieter = "Bitte mindestens einen Mieter angeben.";
  a.mieter.forEach((m, i) => pflicht(`mieter.${i}.name`, m.name));
  for (const feld of ["bezeichnung", "strasse", "plz", "ort"] as const) pflicht(feld, a[feld]);
  pflicht("mietbeginn", w.mietbeginn);
  pflicht("ende", w.ende);
  pflicht("rueckgabeAm", w.rueckgabeAm);
  if (w.ende && w.mietbeginn && w.ende.getTime() < w.mietbeginn.getTime()) f.ende ??= "Das Ende darf nicht vor dem Beginn liegen.";
  if (w.ende && w.rueckgabeAm && w.rueckgabeAm.getTime() > w.ende.getTime()) f.rueckgabeAm ??= "Die Rückgabe darf nicht nach dem Ende des Mietverhältnisses liegen.";
  if (a.ausgleich !== "KEINER") {
    pflicht("ausgleichBetrag", w.ausgleichCent);
    pflicht("ausgleichFaelligAm", w.ausgleichFaelligAm);
  }
  return f;
}

export interface AufhebungVorbelegung {
  vermieter: { name: string; anschrift: string; vertretenDurch: string | null }[];
  mieter: { name: string }[];
  /** Anschrift laut `mietsacheAnschrift` */
  mietsache: { art: EinheitArt; bezeichnung: string; strasse: string; plz: string; ort: string };
  mietvertragVom: Date | null;
  mietbeginn: Date;
  /** Ende am Mietverhältnis, wenn schon eins eingetragen ist */
  ende: Date | null;
}

/** Neuer Entwurf aus dem Bestand; das Ende wählt der Anwender. Ohne Vermieter bzw. Mieter steht je eine leere Zeile zum Ausfüllen. */
export function aufhebungVorbelegen(m: AufhebungVorbelegung): Aufhebungsangaben {
  return aufhebungSchema.parse({
    vermieter: m.vermieter.length > 0 ? m.vermieter.map((v) => ({ name: v.name, anschrift: v.anschrift, vertreter: v.vertretenDurch ?? "" })) : [{}],
    mieter: m.mieter.length > 0 ? m.mieter.map((x) => ({ name: x.name })) : [{}],
    ...m.mietsache,
    mietvertragVom: datumZuEingabe(m.mietvertragVom),
    mietbeginn: datumZuEingabe(m.mietbeginn),
    ende: datumZuEingabe(m.ende),
    rueckgabeAm: datumZuEingabe(m.ende),
    abschlussOrt: m.mietsache.ort,
  });
}
