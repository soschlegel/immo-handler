// Bauteile der Sanierungsschätzung (Paket „kauf3“) als Daten.
//
// Stand 21.12.2026, grobe Richtwerte aus dem Wissensstand des Agenten, vom Betreiber zu prüfen. Die Spannen sind
// absichtlich breit: Sie sollen eine Größenordnung für den Kaufrechner liefern, kein Angebot ersetzen. Beträge brutto
// (mit Umsatzsteuer) in Cent je Bezugsgröße, Arbeit und Material, ohne Fördermittel. Regionale Preise, Ausstattung und
// Zugänglichkeit können die Werte deutlich verschieben. Der Betreiber kann je Bauteil eine eigene Spanne hinterlegen
// (Einstellungen › Kaufrechner, `RichtwertAnpassung`); ohne Anpassung gelten die Werte hier.
//
// Lebensdauer: übliche Nutzungsdauer in Jahren als Spanne (angelehnt an gängige Lebensdauertabellen für Bauteile);
// daraus schlägt die App einen Zustand vor (`zustandAusAlter` in `schaetzung.ts`).
//
// Gemeinschaftseigentum: ob die Maßnahme bei einer Eigentumswohnung typischerweise das gemeinschaftliche Eigentum
// betrifft (dann zahlt die Gemeinschaft über die Rücklage oder eine Sonderumlage, nicht der Käufer direkt). Die
// Teilungserklärung kann anderes bestimmen; das Kennzeichen ist je Objekt änderbar.

export const BEZUGSGROESSEN = ["WOHNFLAECHE", "BAUTEILFLAECHE", "STUECK", "EINHEIT"] as const;
export type Bezugsgroesse = (typeof BEZUGSGROESSEN)[number];

export const BEZUGSGROESSE_TEXT: Record<Bezugsgroesse, string> = {
  WOHNFLAECHE: "je m² Wohnfläche",
  BAUTEILFLAECHE: "je m² Bauteilfläche",
  STUECK: "je Stück",
  EINHEIT: "pauschal je Einheit",
};

/** Kurze Einheit hinter der Menge. */
export const MENGE_EINHEIT: Record<Bezugsgroesse, string> = {
  WOHNFLAECHE: "m²",
  BAUTEILFLAECHE: "m²",
  STUECK: "Stück",
  EINHEIT: "Einheit",
};

/** Wie die Menge vorbelegt wird: Wohnfläche, 1, oder ein Stück je n m² Wohnfläche (mindestens 1). */
export type Vorbelegung = { art: "wohnflaeche" } | { art: "eins" } | { art: "je-qm"; qm: number };

export interface Bauteil {
  kennung: string;
  bezeichnung: string;
  lebensdauerVon: number;
  lebensdauerBis: number;
  bezugsgroesse: Bezugsgroesse;
  /** Cent je Bezugsgröße, brutto */
  vonCent: number;
  bisCent: number;
  /** typischerweise Gemeinschaftseigentum bei einer Eigentumswohnung */
  gemeinschaft: boolean;
  vorbelegung: Vorbelegung;
  /** kurzer Hinweis zur Spanne bzw. zur Menge */
  hinweis: string;
}

export const RICHTWERTE_STAND = "21.12.2026";

export const BAUTEILE: readonly Bauteil[] = [
  {
    kennung: "heizung",
    bezeichnung: "Heizung (Wärmeerzeuger)",
    lebensdauerVon: 20,
    lebensdauerBis: 30,
    bezugsgroesse: "EINHEIT",
    vonCent: 800_000,
    bisCent: 3_500_000,
    gemeinschaft: true,
    vorbelegung: { art: "eins" },
    hinweis: "Gastherme einer Wohnung eher unten, Wärmepumpe eines Hauses eher oben (ohne Förderung). Zentralheizung einer WEG ist Gemeinschaftseigentum.",
  },
  {
    kennung: "heizverteilung",
    bezeichnung: "Heizkörper und Leitungen",
    lebensdauerVon: 30,
    lebensdauerBis: 50,
    bezugsgroesse: "WOHNFLAECHE",
    vonCent: 4_000,
    bisCent: 10_000,
    gemeinschaft: false,
    vorbelegung: { art: "wohnflaeche" },
    hinweis: "Heizkörper in der Wohnung; Steigleitungen gehören meist der Gemeinschaft.",
  },
  {
    kennung: "fenster",
    bezeichnung: "Fenster",
    lebensdauerVon: 25,
    lebensdauerBis: 40,
    bezugsgroesse: "STUECK",
    vonCent: 70_000,
    bisCent: 180_000,
    gemeinschaft: true,
    vorbelegung: { art: "je-qm", qm: 12 },
    hinweis: "Normales Fenster mit Einbau; Menge vorbelegt mit einem Fenster je 12 m² Wohnfläche. Fenster sind in einer WEG meist Gemeinschaftseigentum.",
  },
  {
    kennung: "dach",
    bezeichnung: "Dach (Eindeckung, ggf. Dämmung)",
    lebensdauerVon: 40,
    lebensdauerBis: 60,
    bezugsgroesse: "BAUTEILFLAECHE",
    vonCent: 15_000,
    bisCent: 35_000,
    gemeinschaft: true,
    vorbelegung: { art: "wohnflaeche" },
    hinweis: "Menge vorbelegt mit der Wohnfläche – bitte die (anteilige) Dachfläche eintragen.",
  },
  {
    kennung: "fassade",
    bezeichnung: "Fassade und Dämmung",
    lebensdauerVon: 30,
    lebensdauerBis: 50,
    bezugsgroesse: "BAUTEILFLAECHE",
    vonCent: 6_000,
    bisCent: 25_000,
    gemeinschaft: true,
    vorbelegung: { art: "wohnflaeche" },
    hinweis: "Unten Putz und Anstrich, oben Wärmedämmverbundsystem. Menge vorbelegt mit der Wohnfläche – bitte die (anteilige) Fassadenfläche eintragen.",
  },
  {
    kennung: "geschossdecke",
    bezeichnung: "Oberste Geschossdecke (Dämmung)",
    lebensdauerVon: 40,
    lebensdauerBis: 60,
    bezugsgroesse: "BAUTEILFLAECHE",
    vonCent: 3_000,
    bisCent: 8_000,
    gemeinschaft: true,
    vorbelegung: { art: "wohnflaeche" },
    hinweis: "Begehbare oder nicht begehbare Dämmung; Menge bitte als (anteilige) Deckenfläche eintragen.",
  },
  {
    kennung: "bad",
    bezeichnung: "Bad",
    lebensdauerVon: 25,
    lebensdauerBis: 35,
    bezugsgroesse: "STUECK",
    vonCent: 1_200_000,
    bisCent: 3_000_000,
    gemeinschaft: false,
    vorbelegung: { art: "eins" },
    hinweis: "Komplettes Bad (Fliesen, Sanitär, Leitungen im Bad); Menge = Zahl der Bäder.",
  },
  {
    kennung: "kueche",
    bezeichnung: "Küche",
    lebensdauerVon: 15,
    lebensdauerBis: 25,
    bezugsgroesse: "STUECK",
    vonCent: 500_000,
    bisCent: 1_500_000,
    gemeinschaft: false,
    vorbelegung: { art: "eins" },
    hinweis: "Einbauküche mit Geräten, einfache bis mittlere Ausstattung.",
  },
  {
    kennung: "elektrik",
    bezeichnung: "Elektrik",
    lebensdauerVon: 30,
    lebensdauerBis: 50,
    bezugsgroesse: "WOHNFLAECHE",
    vonCent: 6_000,
    bisCent: 13_000,
    gemeinschaft: false,
    vorbelegung: { art: "wohnflaeche" },
    hinweis: "Leitungen, Dosen, Verteiler in der Wohnung; Hausanschluss und Steigleitungen gehören meist der Gemeinschaft.",
  },
  {
    kennung: "leitungen",
    bezeichnung: "Wasser- und Abwasserleitungen",
    lebensdauerVon: 40,
    lebensdauerBis: 60,
    bezugsgroesse: "WOHNFLAECHE",
    vonCent: 4_000,
    bisCent: 11_000,
    gemeinschaft: true,
    vorbelegung: { art: "wohnflaeche" },
    hinweis: "Strangsanierung ist in einer WEG meist Gemeinschaftseigentum; Leitungen ab der Absperrung in der Wohnung oft Sondereigentum.",
  },
  {
    kennung: "boeden",
    bezeichnung: "Böden",
    lebensdauerVon: 15,
    lebensdauerBis: 30,
    bezugsgroesse: "WOHNFLAECHE",
    vonCent: 4_000,
    bisCent: 12_000,
    gemeinschaft: false,
    vorbelegung: { art: "wohnflaeche" },
    hinweis: "Unten Laminat/Vinyl, oben Parkett oder Fliesen mit Untergrund.",
  },
  {
    kennung: "maler",
    bezeichnung: "Wände und Decken (Maler)",
    lebensdauerVon: 8,
    lebensdauerBis: 15,
    bezugsgroesse: "WOHNFLAECHE",
    vonCent: 1_500,
    bisCent: 4_000,
    gemeinschaft: false,
    vorbelegung: { art: "wohnflaeche" },
    hinweis: "Streichen bzw. Tapezieren, bezogen auf die Wohnfläche (Wand- und Deckenfläche ist etwa das Dreifache).",
  },
  {
    kennung: "innentueren",
    bezeichnung: "Innentüren",
    lebensdauerVon: 30,
    lebensdauerBis: 50,
    bezugsgroesse: "STUECK",
    vonCent: 40_000,
    bisCent: 100_000,
    gemeinschaft: false,
    vorbelegung: { art: "je-qm", qm: 15 },
    hinweis: "Tür mit Zarge und Einbau; Menge vorbelegt mit einer Tür je 15 m² Wohnfläche.",
  },
  {
    kennung: "eingangstuer",
    bezeichnung: "Wohnungs- bzw. Haustür",
    lebensdauerVon: 30,
    lebensdauerBis: 50,
    bezugsgroesse: "STUECK",
    vonCent: 150_000,
    bisCent: 500_000,
    gemeinschaft: true,
    vorbelegung: { art: "eins" },
    hinweis: "Wohnungseingangstüren gehören in einer WEG meist zum Gemeinschaftseigentum.",
  },
  {
    kennung: "balkon",
    bezeichnung: "Balkon",
    lebensdauerVon: 30,
    lebensdauerBis: 50,
    bezugsgroesse: "STUECK",
    vonCent: 500_000,
    bisCent: 2_000_000,
    gemeinschaft: true,
    vorbelegung: { art: "eins" },
    hinweis: "Abdichtung, Beton, Geländer; Belag allein deutlich günstiger. Tragende Teile sind Gemeinschaftseigentum.",
  },
  {
    kennung: "keller",
    bezeichnung: "Keller und Feuchtigkeit",
    lebensdauerVon: 40,
    lebensdauerBis: 60,
    bezugsgroesse: "BAUTEILFLAECHE",
    vonCent: 10_000,
    bisCent: 50_000,
    gemeinschaft: true,
    vorbelegung: { art: "wohnflaeche" },
    hinweis: "Abdichtung je m² Wandfläche, innen eher unten, außen mit Aufgraben oben. Ursache vorher von Fachleuten klären lassen.",
  },
  {
    kennung: "aussenanlagen",
    bezeichnung: "Außenanlagen",
    lebensdauerVon: 20,
    lebensdauerBis: 40,
    bezugsgroesse: "EINHEIT",
    vonCent: 200_000,
    bisCent: 1_500_000,
    gemeinschaft: true,
    vorbelegung: { art: "eins" },
    hinweis: "Wege, Zaun, Entwässerung, Garten; bei einer WEG der Anteil der Einheit.",
  },
];

export const BAUTEIL_KENNUNGEN = BAUTEILE.map((b) => b.kennung) as [string, ...string[]];

const NACH_KENNUNG = new Map(BAUTEILE.map((b) => [b.kennung, b]));

export function bauteil(kennung: string): Bauteil | undefined {
  return NACH_KENNUNG.get(kennung);
}

/** Eigene Spanne des Betreibers je Bauteil (Cent je Bezugsgröße). */
export interface Richtwert {
  vonCent: number;
  bisCent: number;
}

/** Wirksame Spanne: Anpassung des Betreibers, sonst der mitgelieferte Wert. */
export function richtwertFuer(b: Bauteil, anpassungen: ReadonlyMap<string, Richtwert> | Record<string, Richtwert> = {}): Richtwert & { angepasst: boolean } {
  const a = anpassungen instanceof Map ? anpassungen.get(b.kennung) : (anpassungen as Record<string, Richtwert>)[b.kennung];
  return a ? { vonCent: a.vonCent, bisCent: a.bisCent, angepasst: true } : { vonCent: b.vonCent, bisCent: b.bisCent, angepasst: false };
}

/** Vorbelegte Menge in Hundertsteln (1 Stück = 100, 75,5 m² = 7550); ohne Wohnfläche 1 bzw. nichts. */
export function mengeVorbelegt(b: Bauteil, wohnflaecheHundertstel: number | null): number {
  const v = b.vorbelegung;
  if (v.art === "eins") return 100;
  if (wohnflaecheHundertstel === null || wohnflaecheHundertstel <= 0) return 100;
  if (v.art === "wohnflaeche") return wohnflaecheHundertstel;
  return Math.max(1, Math.round(wohnflaecheHundertstel / 100 / v.qm)) * 100;
}
