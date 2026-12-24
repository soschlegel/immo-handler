// „Anlegen und weiterer Eintrag“ im Detailfeld (Paket „optik“): welche Formulare den Knopf haben und was beim nächsten
// Eintrag stehen bleibt. Regel: nur Angaben, die sich beim Erfassen mehrerer Einträge am Stück wirklich wiederholen (Ort,
// Datum, Jahr). Nie Betrag, Beleg, Mietverhältnis, Nummer oder Freitext: Ein stehen gebliebener Wert würde sonst
// unbemerkt ein zweites Mal gebucht. Alles andere steht wieder auf der Vorgabe des Formulars. Reine Funktionen.

/** Namen der Formulare (`adresse` ohne „-neu“) mit den Feldern, die stehen bleiben. */
export const WEITERER = {
  // Stapel von Belegen eines Orts; die Kategorie bleibt leer, weil an ihr Mietverhältnis und „steuerrelevant“ hängen.
  buchung: ["ort", "datum", "art"],
  aufgabe: ["ort"],
  vertrag: ["ort"],
  darlehen: ["ort"],
  // Bescheide eines Jahres für mehrere Einheiten: Die Einheit wechselt, das Jahr nicht.
  grundsteuer: ["jahr"],
  kautionsbewegung: [],
  kontakt: [],
  zaehler: [],
  // Stände nachtragen am selben Zähler: anderer Tag, gleiche Quelle.
  zaehlerstand: ["quelle"],
  dokument: ["kategorie"],
  // Kosten eines Jahres: Jeder Posten ist eine andere Kostenart.
  hauskosten: [],
  posten: [],
  // Mehrere Fahrten zum selben Objekt: Grund und Strecke wiederholen sich, der Tag nie (siehe `LEER_BEIM_WEITEREN`).
  anfahrt: ["grund", "entfernung", "hinUndZurueck"],
  // Der Ort steht fest (Formular an Einheit oder Objekt); sonst ist jeder Gegenstand anders.
  wirtschaftsgut: [],
} as const satisfies Record<string, readonly string[]>;

/**
 * Felder, die beim nächsten Eintrag leer sind, obwohl das Formular eine Vorgabe hat: Eine zweite Anfahrt am selben Tag (Vorgabe
 * heute) wäre fast immer dieselbe Fahrt doppelt gebucht.
 */
const LEER_BEIM_WEITEREN: Partial<Record<string, readonly string[]>> = { anfahrt: ["datum"] };

/** Diese Felder bleiben nie stehen (Test). */
export const NIE_UEBERNEHMEN = ["betrag", "dokumentId", "datei", "beleg", "mietverhaeltnisId", "stand", "nummer", "beschreibung", "titel", "notiz", "lohnanteil", "wohnungId", "bemessung", "bezeichnung", "nutzungsdauer", "naeheres", "weitereEinheiten"];

const artAus = (adresse: string | null | undefined) => /^([a-z]+)-neu(?:\.[^:]+)?$/.exec(adresse ?? "")?.[1];

/** Felder, die beim nächsten Eintrag leer sein sollen, trotz Vorgabe. */
export function leereFelder(adresse: string | null | undefined): Record<string, string> {
  return Object.fromEntries((LEER_BEIM_WEITEREN[artAus(adresse) ?? ""] ?? []).map((name) => [name, ""]));
}

/** Felder, die beim nächsten Eintrag stehen bleiben; null = Formular ohne „weiterer Eintrag“ (auch beim Bearbeiten). */
export function weitererFelder(adresse: string | null | undefined): readonly string[] | null {
  const art = artAus(adresse);
  return art && art in WEITERER ? WEITERER[art as keyof typeof WEITERER] : null;
}

/** Werte des übrig bleibenden Formulars aus dem gerade gespeicherten. */
export function weitererWerte(felder: readonly string[], daten: Iterable<[string, unknown]>): Record<string, string> {
  const werte: Record<string, string> = {};
  // Letzter Wert zählt (Ankreuzfelder schicken das versteckte „nein“ voraus).
  for (const [name, wert] of daten) if (felder.includes(name) && typeof wert === "string") werte[name] = wert;
  return werte;
}
