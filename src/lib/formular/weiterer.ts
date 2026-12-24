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
} as const satisfies Record<string, readonly string[]>;

/** Diese Felder bleiben nie stehen (Test). */
export const NIE_UEBERNEHMEN = ["betrag", "dokumentId", "datei", "beleg", "mietverhaeltnisId", "stand", "nummer", "beschreibung", "titel", "notiz", "lohnanteil", "wohnungId"];

/** Felder, die beim nächsten Eintrag stehen bleiben; null = Formular ohne „weiterer Eintrag“ (auch beim Bearbeiten). */
export function weitererFelder(adresse: string | null | undefined): readonly string[] | null {
  const art = /^([a-z]+)-neu(?:\.[^:]+)?$/.exec(adresse ?? "")?.[1];
  return art && art in WEITERER ? WEITERER[art as keyof typeof WEITERER] : null;
}

/** Werte des übrig bleibenden Formulars aus dem gerade gespeicherten. */
export function weitererWerte(felder: readonly string[], daten: Iterable<[string, unknown]>): Record<string, string> {
  const werte: Record<string, string> = {};
  // Letzter Wert zählt (Ankreuzfelder schicken das versteckte „nein“ voraus).
  for (const [name, wert] of daten) if (felder.includes(name) && typeof wert === "string") werte[name] = wert;
  return werte;
}
