// Gemeinsame Form der Schreiben des Pakets „kaution“ (Zahlungserinnerung, Mahnung, Abrechnung der Mietkaution): Kopf,
// Anrede, Absätze mit einer Tabelle dazwischen, Gruß. Reine Daten; gesetzt wird das PDF in src/server/pdf/brief.ts.
// Absender und Unterschrift folgen der Regel des Schreibens zur Nebenkostenabrechnung (alle Vermieter, alle Mieter).

import { formatiereDatum } from "@/lib/datum";
import { namenListe } from "@/lib/nebenkosten/schreiben";
import { mietsacheWort } from "@/lib/nutzung";
import { anschriftZeilen, type Anschrift } from "./empfaenger";

export interface BriefVermieter {
  name: string;
  anschrift: string;
  vertretenDurch: string | null;
  email: string | null;
  telefon: string | null;
}

export interface BriefBank {
  iban: string;
  kontoinhaber: string | null;
  bank: string | null;
}

export interface Mietsache {
  art: "WOHNUNG" | "HAUS" | "STELLPLATZ";
  bezeichnung: string;
  strasse: string;
  plz: string;
  ort: string;
}

export interface BriefTabelle {
  spalten: { titel: string; rechts?: boolean; anteil: number }[];
  zeilen: string[][];
  /** fette Schlusszeilen, z. B. „Summe“ */
  summen: [string, string][];
}

export interface Brief {
  absender: string[];
  empfaenger: string[];
  datum: string;
  betreff: string;
  anrede: string;
  vorTabelle: string[];
  tabelle: BriefTabelle | null;
  nachTabelle: string[];
  gruss: string;
  unterschrift: string[];
  fusszeile: string;
}

/** „die Wohnung „WE 3““, „das Haus „…““, „den Stellplatz „…““ (Wort je Art aus `mietsacheWort`) */
export function mietsacheText(m: Mietsache): string {
  return `${mietsacheWort(m.art, "akkusativ")} „${m.bezeichnung}“`;
}

export function adresseText(m: Mietsache): string {
  return `${m.strasse}, ${m.plz} ${m.ort}`;
}

export function ibanText(text: string): string {
  return text.replace(/\s+/g, "").replace(/(.{4})/g, "$1 ").trim();
}

/** „X, IBAN … (Bank)“ */
export function bankText(bank: BriefBank): string {
  return `${bank.kontoinhaber ? `${bank.kontoinhaber}, ` : ""}IBAN ${ibanText(bank.iban)}${bank.bank ? ` (${bank.bank})` : ""}`;
}

/** „auf das Konto von X, IBAN …“ bzw. „auf das Ihnen bekannte Konto“ */
export function kontoText(bank: BriefBank | null): string {
  if (!bank) return "auf das Ihnen bekannte Konto";
  return `auf das Konto ${bank.kontoinhaber ? `von ${bank.kontoinhaber}, ` : ""}IBAN ${ibanText(bank.iban)}${bank.bank ? ` (${bank.bank})` : ""}`;
}

/**
 * Kopf, Anrede, Gruß und Unterschrift eines Schreibens. `empfaenger`: Anschrift laut `empfaengerAnschrift`
 * (./empfaenger.ts); ohne Angabe die Mietsache.
 */
export function briefRahmen(e: { vermieter: readonly BriefVermieter[]; mieter: readonly string[]; mietsache: Mietsache; datum: Date; empfaenger?: Anschrift }) {
  const v = e.vermieter;
  const absender = v.length ? [namenListe(v.map((x) => x.name)), ...new Set(v.map((x) => x.anschrift.replace(/\n+/g, ", ")))] : [];
  const kontakt = v.find((x) => x.email || x.telefon);
  if (kontakt) absender.push([kontakt.telefon, kontakt.email].filter(Boolean).join(" · "));
  return {
    absender,
    empfaenger: anschriftZeilen(namenListe(e.mieter), e.empfaenger ?? e.mietsache),
    datum: formatiereDatum(e.datum),
    anrede: e.mieter.length ? `Guten Tag ${namenListe(e.mieter)},` : "Guten Tag,",
    gruss: "Mit freundlichen Grüßen",
    unterschrift: v.map((x) => (x.vertretenDurch ? `${x.name}, vertreten durch ${x.vertretenDurch}` : x.name)),
  };
}

/** Zeichen, die die eingebettete PDF-Schrift (Inter, Zeichenvorrat „latin“) sicher enthält: für Tests der Texte. */
export const PDF_ZEICHEN = /^[\u0020-\u007E\u00A0-\u00AC\u00AE-\u00FF\u2013\u2014\u2018\u2019\u201A\u201C\u201D\u201E\u2022\u2026\u20AC\u2212\n]*$/;
