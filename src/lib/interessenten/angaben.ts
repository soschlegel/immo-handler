// Eingaben über einen Einladungslink (Paket „interessenten“): Form je Phase und Lesen aus dem gespeicherten JSON. Reine Funktionen.
// Alles hier sind Texte Dritter: Vorschläge, die die Verwaltung prüft und einzeln übernimmt (./vorschlaege.ts), und Antworten zur
// Prüfung, die nur an der Eingabe stehen und mit ihr gelöscht werden. Datumswerte JJJJ-MM-TT, Beträge in Cent, leer = null.

import type { InteressentPhase } from "./arten";

export interface AngabenBesichtigung {
  vorname: string;
  name: string;
  anschrift: string | null;
  telefon: string | null;
  email: string | null;
  wunschtermine: string | null;
}

export interface AnmietungPerson {
  vorname: string;
  name: string;
  beruf: string | null;
  arbeitgeber: string | null;
  /** nur bei der Frage nach dem Betrag */
  einkommenCent: number | null;
}

export interface AngabenAnmietung {
  personen: AnmietungPerson[];
  erwachsene: number | null;
  kinder: number | null;
  /** Miete zahlt eine öffentliche Stelle vollständig und direkt */
  oeffentlicheStelle: boolean | null;
  /** nur bei der Schwellenfrage: reicht das gemeinsame Einkommen? */
  schwelleErreicht: boolean | null;
  /** Schwelle, zu der geantwortet wurde (Cent) */
  schwelleCent: number | null;
  haustiere: boolean | null;
  haustiereWelche: string | null;
  insolvenz: boolean | null;
  raeumungstitel: boolean | null;
}

export interface VertragsPerson {
  anrede: "HERR" | "FRAU" | null;
  vorname: string;
  name: string;
  geburtsdatum: string | null;
  anschrift: string | null;
  telefon: string | null;
  email: string | null;
}

export interface AngabenEntscheidung {
  /** zwei aufeinanderfolgende Monate, mehr als eine Monatsmiete */
  verzugZweiMonate: boolean | null;
  /** Zeitraum von mehr als zwei Monaten, mindestens zwei Monatsmieten */
  verzugLaenger: boolean | null;
  kuendigung: boolean | null;
  kuendigungWelche: string | null;
  /** Gelegenheit, Gründe vorzutragen */
  gruende: string | null;
  personen: VertragsPerson[];
  iban: string | null;
  kontoinhaber: string | null;
  notfallName: string | null;
  notfallTelefon: string | null;
  notfallBeziehung: string | null;
}

export type Angaben = { phase: "BESICHTIGUNG"; daten: AngabenBesichtigung } | { phase: "ANMIETUNG"; daten: AngabenAnmietung } | { phase: "ENTSCHEIDUNG"; daten: AngabenEntscheidung };

type Roh = Record<string, unknown>;
const objekt = (w: unknown): Roh => (w && typeof w === "object" && !Array.isArray(w) ? (w as Roh) : {});
const text = (w: unknown): string | null => (typeof w === "string" && w.trim() ? w : null);
const zahl = (w: unknown): number | null => (typeof w === "number" && Number.isSafeInteger(w) && w >= 0 ? w : null);
const jaNein = (w: unknown): boolean | null => (typeof w === "boolean" ? w : null);
const liste = (w: unknown): Roh[] => (Array.isArray(w) ? w.map(objekt) : []);

/** Liest das gespeicherte JSON; Fehlendes wird leer. null ohne Eingabe. */
export function leseAngaben(phase: InteressentPhase, json: unknown): Angaben | null {
  if (json === null || json === undefined) return null;
  const o = objekt(json);
  const person = (p: Roh) => ({ vorname: text(p.vorname) ?? "", name: text(p.name) ?? "" });
  if (phase === "BESICHTIGUNG") {
    return { phase, daten: { ...person(o), anschrift: text(o.anschrift), telefon: text(o.telefon), email: text(o.email), wunschtermine: text(o.wunschtermine) } };
  }
  if (phase === "ANMIETUNG") {
    return {
      phase,
      daten: {
        personen: liste(o.personen).map((p) => ({ ...person(p), beruf: text(p.beruf), arbeitgeber: text(p.arbeitgeber), einkommenCent: zahl(p.einkommenCent) })),
        erwachsene: zahl(o.erwachsene),
        kinder: zahl(o.kinder),
        oeffentlicheStelle: jaNein(o.oeffentlicheStelle),
        schwelleErreicht: jaNein(o.schwelleErreicht),
        schwelleCent: zahl(o.schwelleCent),
        haustiere: jaNein(o.haustiere),
        haustiereWelche: text(o.haustiereWelche),
        insolvenz: jaNein(o.insolvenz),
        raeumungstitel: jaNein(o.raeumungstitel),
      },
    };
  }
  return {
    phase,
    daten: {
      verzugZweiMonate: jaNein(o.verzugZweiMonate),
      verzugLaenger: jaNein(o.verzugLaenger),
      kuendigung: jaNein(o.kuendigung),
      kuendigungWelche: text(o.kuendigungWelche),
      gruende: text(o.gruende),
      personen: liste(o.personen).map((p) => ({
        ...person(p),
        anrede: p.anrede === "HERR" || p.anrede === "FRAU" ? p.anrede : null,
        geburtsdatum: text(p.geburtsdatum),
        anschrift: text(p.anschrift),
        telefon: text(p.telefon),
        email: text(p.email),
      })),
      iban: text(o.iban),
      kontoinhaber: text(o.kontoinhaber),
      notfallName: text(o.notfallName),
      notfallTelefon: text(o.notfallTelefon),
      notfallBeziehung: text(o.notfallBeziehung),
    },
  };
}
