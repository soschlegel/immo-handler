// Gemeinsame Form der Schreiben an Mieter (Nebenkostenabrechnung, Zahlungserinnerung, Mahnung, Abrechnung der Mietkaution):
// Kopf, Anrede, Absätze mit einer Tabelle dazwischen, Gruß, Anlagen. Reine Daten; gesetzt wird das PDF in
// src/server/pdf/brief.ts.
//
// Regeln (Paket „schreiben2“):
// 1. Absender ist eine einzige Zeile: alle Vermieter und die Anschrift des ersten. Passt sie nicht, gilt die nächste kürzere
//    Fassung („A u. a. · Anschrift“, dann nur die Namen), zuletzt wird gekürzt – nie umgebrochen (`waehleZeile`).
// 2. Vor dem Datum steht der Ort des ersten Vermieters, wenn seine Anschrift auf „PLZ Ort“ endet.
// 3. Kontakt (Telefon, E-Mail) steht als Satz am Ende, wenn beim Vermieter hinterlegt.
// 4. Der Name steht am Ende genau einmal je Vermieter.
// 5. Version und Stand des Mustertexts (`vorlage`) stehen nur in den Angaben des Dokuments, nie auf dem Papier.
// 6. „ich“ oder „wir“ bestimmt `schreibForm` (./form.ts), Anrede und „Herrn“/„Frau“ ./anrede.ts.

import { formatiereDatum } from "@/lib/datum";
import { mietsacheWort } from "@/lib/nutzung";
import { anredeZeile, anschriftNamen, type BriefMieter } from "./anrede";
import { anschriftZeilen, type Anschrift } from "./empfaenger";
import { formWahl, schreibForm, type Personenart, type SchreibForm } from "./form";
import { namenListe } from "./namen";

export type { BriefMieter } from "./anrede";

export interface BriefVermieter {
  name: string;
  /** Person oder Gesellschaft; leer = nicht angegeben (./form.ts Regel 1) */
  personenart?: Personenart | null;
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
  /** ohne Linien und Kopf, eingerückt (kurze Rechnung im Anschreiben; dann genau zwei Spalten) */
  schlicht?: boolean;
}

export interface Brief {
  /** Fassungen der Absenderzeile, längste zuerst (Regel 1) */
  absender: string[];
  empfaenger: string[];
  /** „Hamburg, 23.12.2026“ bzw. nur das Datum */
  datum: string;
  /** Kopfzeile jeder Seite */
  kopfzeile: string;
  betreff: string;
  /** zweite Zeile unter dem Betreff, z. B. die Wohnung */
  unterzeile?: string;
  anrede: string;
  vorTabelle: string[];
  tabelle: BriefTabelle | null;
  nachTabelle: string[];
  gruss: string;
  unterschrift: string[];
  /** Namen der Anlagen für die Zeile „Anlagen: …“ */
  anlagen?: string[];
  /** Mustertext mit Version und Stand (nur Metadaten, Regel 5) */
  vorlage: string;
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

/** Fassungen der Absenderzeile (Regel 1), längste zuerst; leer ohne Vermieter. */
export function absenderFassungen(vermieter: readonly BriefVermieter[]): string[] {
  if (vermieter.length === 0) return [];
  const anschrift = vermieter[0].anschrift
    .split(/[\n,]+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .join(" · ");
  const namen = namenListe([...new Set(vermieter.map((v) => v.name.trim()))]);
  const kurz = vermieter.length > 1 ? `${vermieter[0].name.trim()} u. a.` : null;
  return [`${namen} · ${anschrift}`, ...(kurz ? [`${kurz} · ${anschrift}`] : []), namen];
}

/** Erste Fassung, die in eine Zeile passt; passt keine, die letzte mit „…“ gekürzt. */
export function waehleZeile(fassungen: readonly string[], passt: (text: string) => boolean): string {
  const da = fassungen.map((f) => f.replace(/\s+/g, " ").trim());
  const eine = da.find(passt);
  if (eine !== undefined) return eine;
  let t = da.at(-1) ?? "";
  while (t.length > 1 && !passt(`${t}…`)) t = t.slice(0, -1).trimEnd();
  return `${t}…`;
}

/** Ort aus einer Anschrift, die auf „PLZ Ort“ endet; sonst null. */
export function ortAus(anschrift: string): string | null {
  return /(?:^|[\s,])\d{5}\s+([^\d\s,][^,\n]*?)\s*$/.exec(anschrift)?.[1] ?? null;
}

/** „Sie erreichen mich telefonisch unter …, per E-Mail unter ….“; leer ohne Angaben (Regel 3). */
export function kontaktSatz(vermieter: readonly BriefVermieter[], form: SchreibForm): string {
  const v = vermieter.find((x) => x.email?.trim() || x.telefon?.trim());
  if (!v) return "";
  const wege = [v.telefon?.trim() ? `telefonisch unter ${v.telefon.trim()}` : null, v.email?.trim() ? `per E-Mail unter ${v.email.trim()}` : null].filter(Boolean);
  return `Sie erreichen ${formWahl(form)("mich", "uns")} ${wege.join(" oder ")}.`;
}

/** Sätze zu einem Absatz; leere entfallen. */
export function saetze(...teile: (string | null | undefined | false)[]): string {
  return teile.filter(Boolean).join(" ");
}

/**
 * Kopf, Anrede, Gruß und Unterschrift eines Schreibens. `titel` steht mit den Mietern in der Kopfzeile jeder Seite;
 * `empfaenger`: Anschrift laut `empfaengerAnschrift` (./empfaenger.ts), ohne Angabe die Mietsache.
 */
export function briefRahmen(e: { titel: string; vermieter: readonly BriefVermieter[]; mieter: readonly BriefMieter[]; mietsache: Mietsache; datum: Date; empfaenger?: Anschrift }) {
  const v = e.vermieter;
  const ort = v.length ? ortAus(v[0].anschrift) : null;
  const namen = namenListe(e.mieter.map((m) => m.name));
  return {
    absender: absenderFassungen(v),
    empfaenger: anschriftZeilen(anschriftNamen(e.mieter), e.empfaenger ?? e.mietsache),
    datum: `${ort ? `${ort}, ` : ""}${formatiereDatum(e.datum)}`,
    kopfzeile: namen ? `${e.titel} · ${namen}` : e.titel,
    anrede: anredeZeile(e.mieter),
    gruss: "Mit freundlichen Grüßen",
    unterschrift: [...new Set(v.map((x) => (x.vertretenDurch ? `${x.name.trim()}, vertreten durch ${x.vertretenDurch}` : x.name.trim())))],
  };
}

/** Form der Schreiben dieser Vermieter samt Wähler für die Sätze. */
export function briefForm(vermieter: readonly BriefVermieter[]) {
  const form = schreibForm(vermieter);
  return { form, f: formWahl(form) };
}

/** Zeichen, die die eingebettete PDF-Schrift (Inter, Zeichenvorrat „latin“) sicher enthält: für Tests der Texte. */
export const PDF_ZEICHEN = /^[\u0020-\u007E\u00A0-\u00AC\u00AE-\u00FF\u2013\u2014\u2018\u2019\u201A\u201C\u201D\u201E\u2022\u2026\u20AC\u2212\n]*$/;
