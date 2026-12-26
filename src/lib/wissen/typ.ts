// Wissen (Paket „wissen“): Fachartikel fürs Vermieten als Dateien unter ./artikel. Anders als die Hilfe (Bedienung der App) beschreiben
// sie Rechtslage und Abläufe. Reine Daten, damit Oberfläche, Suche, REST und MCP denselben Text lesen.
//
// Regeln für den Inhalt (docs/entwurf.md, Abschnitt „Wissen“):
// - Jede Aussage zur Rechtslage ist im Original nachgelesen; Fundstelle und „gelesen am“ stehen in den Quellen des Artikels. Was nicht
//   belegt ist, fehlt oder ist ausdrücklich als Praxis bzw. als offen gekennzeichnet.
// - Eigene Worte, keine Werte einzelner Orte: Dafür gibt es die eigenen Notizen.
// - Ändert sich der Text inhaltlich, wird `stand` neu gesetzt.
// - Die `id` wird nie umbenannt: Links und Notizen hängen daran. Entfällt ein Artikel, stehen seine Notizen unter „Sonstiges“.

/** Themen in Anzeige-Reihenfolge. Ein Thema je Zeile. */
export const WISSEN_THEMEN = [
  { id: "leistungsbezieher", titel: "Vermieten an Leistungsbezieher" },
  { id: "vertrag", titel: "Vertrag und Laufzeit" },
  { id: "miete", titel: "Miete und Mieterhöhung" },
  { id: "nebenkosten", titel: "Nebenkosten, Fristen und Kaution" },
] as const;

export type WissenThema = (typeof WISSEN_THEMEN)[number]["id"];

export interface WissenQuelle {
  /** z. B. „§ 556 BGB – Vereinbarungen über Betriebskosten“ */
  bezeichnung: string;
  /** Absatz und Satz, auf die sich der Artikel stützt */
  fundstelle: string;
  /** amtliche Adresse */
  adresse: string;
  /** JJJJ-MM-TT */
  gelesenAm: string;
}

export interface WissenAbschnitt {
  /** Anker im Artikel, z. B. /wissen/kaution#anlage */
  id: string;
  titel: string;
  /**
   * Einfacher Text: Absätze durch Leerzeilen getrennt, Listen mit „- “, `**fett**` und `[Text](/pfad)` für Seiten der App
   * (src/lib/wissen/text.ts). Kein HTML.
   */
  text: string;
}

export interface WissenArtikel {
  id: string;
  thema: WissenThema;
  titel: string;
  /** Das Wichtigste in ein bis zwei Sätzen. */
  kurz: string;
  /** Rechtsstand, JJJJ-MM-TT */
  stand: string;
  abschnitte: WissenAbschnitt[];
  quellen: WissenQuelle[];
}

export const WISSEN_HINWEIS =
  "Einordnung für private Vermieter, keine Rechtsberatung. Maßgeblich ist der Gesetzestext; im Einzelfall und bei Streit hilft ein Anwalt oder ein Eigentümerverband.";

/** Quellen mit gemeinsamem Lesedatum: `const { bgb } = quellenVom("2026-12-26")`. */
export function quellenVom(gelesenAm: string) {
  const gesetz = (kuerzel: string, ordner: string) => (paragraf: string, titel: string, fundstelle: string): WissenQuelle => ({
    bezeichnung: `§ ${paragraf} ${kuerzel} – ${titel}`,
    fundstelle,
    adresse: `https://www.gesetze-im-internet.de/${ordner}/__${paragraf.replace(/\s/g, "")}.html`,
    gelesenAm,
  });
  return {
    bgb: gesetz("BGB", "bgb"),
    sgb2: gesetz("SGB II", "sgb_2"),
    sgb12: gesetz("SGB XII", "sgb_12"),
    wogg: gesetz("WoGG", "wogg"),
    wogv: gesetz("WoGV", "wogv"),
    betrkv: gesetz("BetrKV", "betrkv"),
    enwg: gesetz("EnWG", "enwg_2005"),
    heizkostenv: gesetz("HeizkostenV", "heizkostenv"),
    co2: gesetz("CO2KostAufG", "co2kostaufg"),
    tkg: gesetz("TKG", "tkg_2021"),
    /** Urteil des VIII. Zivilsenats; `jahr` = Ordner beim BGH (Jahr des Aktenzeichens) */
    bgh: (aktenzeichen: string, vom: string, jahr: number, thema: string, fundstelle: string): WissenQuelle => ({
      bezeichnung: `BGH, Urteil vom ${vom}, ${aktenzeichen} – ${thema}`,
      fundstelle,
      adresse: `https://www.bundesgerichtshof.de/SharedDocs/Entscheidungen/DE/Zivilsenate/VIII_ZS/${jahr}/${aktenzeichen.replace(/ /g, "_").replace("/", "-")}.pdf?__blob=publicationFile`,
      gelesenAm,
    }),
    andere: (bezeichnung: string, fundstelle: string, adresse: string): WissenQuelle => ({ bezeichnung, fundstelle, adresse, gelesenAm }),
  };
}
