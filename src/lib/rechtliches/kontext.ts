// Kontext der öffentlichen Rechtsseiten (Paket „Rechtliches“, Muster: Digital Brain, lib/legal/text.ts).
//
// Die Texte unter /datenschutz, /nutzungsbedingungen und /impressum beschreiben, was DIESE Installation tatsächlich
// tut. Wovon sie abhängen, steht in diesem Objekt; ermittelt wird es serverseitig (src/server/rechtliches.ts), die
// Texte selbst sind reine Funktionen (datenschutz.ts, nutzungsbedingungen.ts, impressum.ts) und damit testbar.
//
// Regel (AGENTS.md): Verarbeitet ein Paket neue Daten oder kommt ein Empfänger dazu, werden die Texte im selben
// Commit angepasst und RECHTLICHES_FASSUNG erhöht. Keine Rechtsberatung – der Betreiber verantwortet die Texte.

/** Stand der Texte – bei jeder inhaltlichen Änderung Datum und Fassung erhöhen. */
export const RECHTLICHES_FASSUNG = "26.12.2026, Fassung 27";

/**
 * Veröffentlichte Angaben zum Betreiber = Vermieter-Angaben „für alle Wohnobjekte“ (Einstellungen › Allgemein › Vermieter).
 * Nie die Bankverbindung.
 */
export interface Betreiber {
  name: string;
  anschrift: string;
  vertretenDurch: string | null;
  email: string | null;
  telefon: string | null;
}

/** Art des wirksamen KI-Endpunkts – nie sein Name oder seine Adresse. */
export type KiArt = "fremd" | "lokal";

/** Gmail-Abruf: verbunden; getrennt, aber früher abgerufene E-Mails sind noch gespeichert; oder nie genutzt (null). */
export type GmailStand = "verbunden" | "getrennt";

export interface RechtlicherKontext {
  /** null = keine Angaben hinterlegt (neutrale Formulierung). */
  betreiber: Betreiber | null;
  /** Eingerichtete Anmeldewege für die Verwaltung, z. B. ["GitHub", "Google"]. */
  anmeldewege: string[];
  gmail: GmailStand | null;
  /** Paket „mailversand“: Arten der eingerichteten Versandwege; „frueher“ = keiner (mehr), aber gesendete E-Mails sind gespeichert; null = nie genutzt */
  versand: { gmail: boolean; smtp: boolean } | "frueher" | null;
  /** null = keine KI wirksam (der Punkt entfällt). */
  ki: KiArt | null;
}

/** Ein Abschnitt einer Rechtsseite: Überschrift, Absätze, Aufzählung, Absätze danach. */
export interface RechtsAbschnitt {
  titel: string;
  absaetze?: string[];
  punkte?: string[];
  danach?: string[];
}

/** „der Betreiber dieser Installation“ bzw. sein Name. */
export function wer(b: Betreiber | null): string {
  return b?.name || "der Betreiber dieser Installation";
}

/** Wie man den Betreiber erreicht – ohne Angaben über die einladende Person bzw. den Vermieter. */
export function kontaktWeg(b: Betreiber | null): string {
  if (b?.email) return `per E-Mail an ${b.email}`;
  return "über die Person, die Sie eingeladen hat – bei Mietern über Ihre Vermieterin oder Ihren Vermieter";
}

/** Mehrzeilige Anschrift in einer Zeile. */
export function anschriftEinzeilig(anschrift: string): string {
  return anschrift
    .split(/\s*\n\s*/)
    .map((z) => z.trim())
    .filter(Boolean)
    .join(", ");
}

/** Text einer Seite als eine Zeichenkette (für Tests und Volltext). */
export function alsText(abschnitte: RechtsAbschnitt[]): string {
  return abschnitte.flatMap((a) => [a.titel, ...(a.absaetze ?? []), ...(a.punkte ?? []), ...(a.danach ?? [])]).join("\n");
}
