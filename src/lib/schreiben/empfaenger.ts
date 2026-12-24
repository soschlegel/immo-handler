// Empfänger-Anschrift aller Schreiben an Mieter (Paket „schreiben“): Zahlungserinnerung, Mahnung, Abrechnung der
// Mietkaution und Schreiben zur Nebenkostenabrechnung. Die einzige Stelle, die entscheidet, wohin ein Schreiben geht.
// Reine Funktionen; Kalendertage um 00:00 UTC.
//
// Regeln:
// 1. Bis einschließlich zum letzten Tag des Mietverhältnisses (Ende) geht das Schreiben an die Mietsache.
// 2. Liegt das Datum des Schreibens nach dem Ende, geht es an die „Anschrift nach Auszug“ des Mietverhältnisses, wenn
//    Straße und Ort eingetragen sind.
// 3. Fehlt sie dann, bleibt die Anschrift der Mietsache, und es gibt einen sichtbaren Hinweis (nie still).
//
// Beispiel: Ende 30.04.2025, Schreiben vom 01.02.2026, neue Anschrift „Birkenstraße 4, 09112 Chemnitz“ → an die
// Birkenstraße; ohne neue Anschrift → an die Mietsache mit Hinweis „Neue Anschrift fehlt …“.

export interface Anschrift {
  strasse: string;
  plz: string;
  ort: string;
}

/**
 * Anschrift der Mietsache (Paket „schreiben2“): Straße und Hausnummer der Einheit, wenn sie von der des Wohnobjekts abweicht,
 * dazu der Zusatz („App. 3“); PLZ und Ort immer vom Wohnobjekt. Beispiel: Objekt „Lindenallee 12 + 14“, Einheit „Lindenallee
 * 12“ mit Zusatz „App. 3“ → „Lindenallee 12, App. 3“. Die einzige Stelle, aus der Schreiben die Anschrift der Mietsache nehmen.
 */
export function mietsacheAnschrift(einheit: { anschriftStrasse?: string | null; anschriftZusatz?: string | null }, objekt: Anschrift): Anschrift {
  const strasse = einheit.anschriftStrasse?.trim() || objekt.strasse;
  const zusatz = einheit.anschriftZusatz?.trim();
  return { strasse: zusatz ? `${strasse}, ${zusatz}` : strasse, plz: objekt.plz, ort: objekt.ort };
}

export interface NeueAnschrift {
  strasse: string | null;
  plz: string | null;
  ort: string | null;
}

export type EmpfaengerQuelle = "mietsache" | "nach_auszug" | "mietsache_ohne_neue";

export interface Empfaenger {
  anschrift: Anschrift;
  quelle: EmpfaengerQuelle;
  /** Hinweis für die Oberfläche (Regel 3), sonst null */
  hinweis: string | null;
}

export const HINWEIS_NEUE_ANSCHRIFT_FEHLT =
  "Neue Anschrift fehlt – das Schreiben geht an die alte Anschrift (die Mietsache). Bitte am Mietverhältnis unter „Bearbeiten“ die Anschrift nach Auszug eintragen.";

/** Ob eine neue Anschrift brauchbar ist (Straße und Ort). */
export function neueAnschriftVorhanden(n: NeueAnschrift | null | undefined): n is NeueAnschrift & { strasse: string; ort: string } {
  return !!n && !!n.strasse?.trim() && !!n.ort?.trim();
}

/** Ob das Mietverhältnis am Tag `datum` schon beendet ist (Tag nach dem Ende oder später). */
export function nachMietende(ende: Date | null, datum: Date): boolean {
  return ende !== null && ende.getTime() < datum.getTime();
}

/** Regeln 1–3. */
export function empfaengerAnschrift(e: { mietsache: Anschrift; ende: Date | null; neu: NeueAnschrift | null }, datum: Date): Empfaenger {
  if (!nachMietende(e.ende, datum)) return { anschrift: e.mietsache, quelle: "mietsache", hinweis: null };
  if (neueAnschriftVorhanden(e.neu)) {
    return { anschrift: { strasse: e.neu.strasse.trim(), plz: e.neu.plz?.trim() ?? "", ort: e.neu.ort.trim() }, quelle: "nach_auszug", hinweis: null };
  }
  return { anschrift: e.mietsache, quelle: "mietsache_ohne_neue", hinweis: HINWEIS_NEUE_ANSCHRIFT_FEHLT };
}

/** Zeilen des Anschriftfelds: Namen (`anschriftNamen` in ./anrede.ts), Straße, PLZ und Ort. */
export function anschriftZeilen(namen: readonly string[], a: Anschrift): string[] {
  return [...namen, a.strasse, [a.plz, a.ort].filter((x) => x.trim()).join(" ")];
}
