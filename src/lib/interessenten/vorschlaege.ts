// Eingaben als Vorschläge zum Übernehmen (Paket „interessenten“). Reine Funktion: vergleicht die gespeicherten Stammdaten eines
// Interessenten mit den Eingaben seiner Links.
//
// Regeln:
// 1. Übernommen wird nur, was ein Mensch auswählt; hier entsteht nur die Liste „bisher → neu“.
// 2. Mehrere Links: Es gilt je Feld die jüngste Eingabe; leere Eingaben schlagen nichts vor (sie löschen keine Stammdaten).
// 3. Personen werden über den Namen zugeordnet (ohne Groß-/Kleinschreibung), sonst über ihren Platz, wenn die Person dort noch keine
//    eigene Entsprechung hat; sonst ist es eine neue Person. Beispiel: gespeichert „Mara Muster“, Eingabe „Mara Muster“, „Jo Test“ →
//    Vorschläge für Mara, Jo als neue Person.
// 4. Antworten zur Prüfung (Beruf, Arbeitgeber, Einkommen, Haustiere, Insolvenz, Räumungstitel, Mietschulden, Kündigung) werden nie
//    vorgeschlagen: Sie bleiben an der Eingabe und verschwinden mit ihr.

import { formatiereDatum, leseDatum } from "@/lib/datum";
import { formatiereIban } from "@/lib/iban";
import { MIETER_ANREDE_TEXT } from "@/lib/schreiben/anrede";
import type { Angaben } from "./angaben";
import { MAX_PERSONEN } from "./arten";
import { personName } from "./regeln";

export const PERSON_FELDER = ["anrede", "vorname", "name", "geburtsdatum", "anschrift", "telefon", "email"] as const;
export type PersonFeld = (typeof PERSON_FELDER)[number];
export const EIGENE_FELDER = ["erwachsene", "kinder", "iban", "kontoinhaber", "notfallName", "notfallTelefon", "notfallBeziehung"] as const;
export type EigenesFeld = (typeof EIGENE_FELDER)[number];

const PERSON_TEXT: Record<PersonFeld, string> = { anrede: "Anrede", vorname: "Vorname", name: "Name", geburtsdatum: "Geburtsdatum", anschrift: "Bisherige Anschrift", telefon: "Telefon", email: "E-Mail" };
const EIGENE_TEXT: Record<EigenesFeld, string> = {
  erwachsene: "Einziehende Erwachsene",
  kinder: "Einziehende Kinder",
  iban: "IBAN",
  kontoinhaber: "Kontoinhaber",
  notfallName: "Notfallkontakt: Name",
  notfallTelefon: "Notfallkontakt: Telefon",
  notfallBeziehung: "Notfallkontakt: Beziehung",
};

export type PersonWerte = Partial<Record<PersonFeld, string | null>> & { vorname: string; name: string };
export interface StandDaten {
  /** in der Reihenfolge der Personen; Geburtsdatum JJJJ-MM-TT */
  personen: PersonWerte[];
  eigene: Record<EigenesFeld, string | null>;
}

export interface Vorschlag {
  /** „person.0.telefon“ bzw. „eigen.iban“ */
  schluessel: string;
  gruppe: string;
  bezeichnung: string;
  bisher: string;
  neu: string;
  /** gespeicherter Wert, wie ihn der Dienst übernimmt */
  wert: string;
  /** Person, die es noch nicht gibt */
  neuePerson: boolean;
}

const norm = (w: string | null | undefined) => (w ?? "").replace(/\s+/g, " ").trim();
const gleicherName = (a: PersonWerte, b: PersonWerte) => norm(personName(a)).toLowerCase() === norm(personName(b)).toLowerCase();

function anzeige(feld: PersonFeld | EigenesFeld, wert: string | null | undefined): string {
  const w = norm(wert);
  if (!w) return "";
  if (feld === "anrede") return MIETER_ANREDE_TEXT[w as "HERR"] ?? w;
  if (feld === "geburtsdatum") return formatiereDatum(leseDatum(w));
  if (feld === "iban") return formatiereIban(w);
  return w;
}

function personenAus(a: Angaben): PersonWerte[] {
  if (a.phase !== "BESICHTIGUNG") return a.daten.personen.map((p) => ({ ...p }));
  const { vorname, name, anschrift, telefon, email } = a.daten;
  return [{ vorname, name, anschrift, telefon, email }];
}

function eigeneAus(a: Angaben): Partial<Record<EigenesFeld, string | null>> {
  if (a.phase === "ANMIETUNG") return { erwachsene: a.daten.erwachsene === null ? null : String(a.daten.erwachsene), kinder: a.daten.kinder === null ? null : String(a.daten.kinder) };
  if (a.phase === "ENTSCHEIDUNG") {
    const { iban, kontoinhaber, notfallName, notfallTelefon, notfallBeziehung } = a.daten;
    return { iban, kontoinhaber, notfallName, notfallTelefon, notfallBeziehung };
  }
  return {};
}

/** Vorschläge aus den Eingaben, älteste zuerst übergeben (Regel 2). */
export function baueVorschlaege(stand: StandDaten, eingaben: readonly Angaben[]): Vorschlag[] {
  const ziel: PersonWerte[] = stand.personen.map((p) => ({ ...p }));
  const eigene: Partial<Record<EigenesFeld, string>> = {};
  for (const a of eingaben) {
    const personen = personenAus(a).filter((p) => norm(personName(p)));
    // Regel 3: erst über den Namen, dann über den Platz, sonst neu
    const vergeben = new Set<number>();
    const platz = personen.map((p) => {
      const i = ziel.findIndex((z, k) => !vergeben.has(k) && gleicherName(z, p));
      if (i >= 0) vergeben.add(i);
      return i;
    });
    personen.forEach((p, i) => {
      let k = platz[i];
      if (k < 0 && i < stand.personen.length && !vergeben.has(i)) k = i;
      if (k < 0) {
        if (ziel.length >= MAX_PERSONEN) return;
        k = ziel.length;
        ziel.push({ vorname: "", name: "" });
      }
      vergeben.add(k);
      for (const f of PERSON_FELDER) if (norm(p[f])) ziel[k][f] = f === "anschrift" ? p[f]!.trim() : norm(p[f]);
    });
    for (const [f, w] of Object.entries(eigeneAus(a))) if (norm(w)) eigene[f as EigenesFeld] = norm(w);
  }
  const liste: Vorschlag[] = [];
  ziel.forEach((p, i) => {
    const alt = stand.personen[i];
    const gruppe = alt ? personName(alt) : `Neue Person: ${personName(p)}`;
    for (const f of PERSON_FELDER) {
      const neu = norm(p[f]);
      if (!neu || neu === norm(alt?.[f])) continue;
      liste.push({ schluessel: `person.${i}.${f}`, gruppe, bezeichnung: PERSON_TEXT[f], bisher: anzeige(f, alt?.[f]), neu: anzeige(f, p[f]), wert: p[f]!, neuePerson: !alt });
    }
  });
  for (const f of EIGENE_FELDER) {
    const neu = eigene[f];
    if (neu === undefined || neu === norm(stand.eigene[f])) continue;
    liste.push({ schluessel: `eigen.${f}`, gruppe: "Gemeinsame Angaben", bezeichnung: EIGENE_TEXT[f], bisher: anzeige(f, stand.eigene[f]), neu: anzeige(f, neu), wert: neu, neuePerson: false });
  }
  return liste;
}
