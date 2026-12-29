// Ansicht je Person (Paket „ansicht“): „Eigenheim“, „Vermietung“ oder „Beides“. Einzige Stelle, die festlegt, was in welcher Ansicht zu
// sehen ist; Seiten, Navigation und Formulare fragen `zeigt` bzw. `sichtbar` und haben keine eigenen Bedingungen.
//
// Es ist nur eine Ansicht: keine Rechte, keine Mandanten, keine Datenänderung. Dienste, REST, MCP, Worker und Erinnerungen kennen sie nicht;
// jede Adresse bleibt erreichbar (dann mit Hinweis, `bereichDerAdresse`). Im Zweifel bleibt etwas sichtbar.

export const ANSICHTEN = ["BEIDES", "EIGENHEIM", "VERMIETUNG"] as const;
export type Ansicht = (typeof ANSICHTEN)[number];

export const ANSICHT_TITEL: Record<Ansicht, string> = { BEIDES: "Beides", EIGENHEIM: "Eigenheim", VERMIETUNG: "Vermietung" };

export const ANSICHT_TEXT: Record<Ansicht, string> = {
  BEIDES: "Alles anzeigen.",
  EIGENHEIM: "Ohne alles rund ums Vermieten: Mieter, Mietkonto, Nebenkostenabrechnung, Interessenten, Exposé, Steuer-Report für Vermietung.",
  VERMIETUNG: "Ohne das, was nur selbst Genutztes betrifft: Selbstnutzung eintragen und § 35a für die eigene Einheit im Steuer-Report.",
};

export function istAnsicht(wert: unknown): wert is Ansicht {
  return typeof wert === "string" && (ANSICHTEN as readonly string[]).includes(wert);
}

interface BereichAngabe {
  titel: string;
  eigenheim: boolean;
  vermietung: boolean;
}

/** Bereich × Ansicht; in „Beides“ ist alles sichtbar. Was hier nicht steht, ist in jeder Ansicht sichtbar. */
export const ANSICHT_BEREICHE = {
  // Ein Bereich je Zeile.
  mietverhaeltnisse: { titel: "Mieter und Mietverhältnisse", eigenheim: false, vermietung: true },
  interessenten: { titel: "Neuvermietung, Interessenten und Einladungslinks", eigenheim: false, vermietung: true },
  mietvertraege: { titel: "Mietverträge und Aufhebungsverträge", eigenheim: false, vermietung: true },
  uebergaben: { titel: "Übergabeprotokolle", eigenheim: false, vermietung: true },
  mietkonto: { titel: "Mietkonto, Rückstände und Kaltmiete", eigenheim: false, vermietung: true },
  mietanpassung: { titel: "Mieterhöhung, Indexmiete und Vergleichsmiete", eigenheim: false, vermietung: true },
  nebenkosten: { titel: "Nebenkostenabrechnung und Hauskosten", eigenheim: false, vermietung: true },
  expose: { titel: "Exposé zur Neuvermietung", eigenheim: false, vermietung: true },
  mietbank: { titel: "Bankverbindung für Schreiben an Mieter", eigenheim: false, vermietung: true },
  mieterzugang: { titel: "Mieterbereich und Freigaben für Mieter", eigenheim: false, vermietung: true },
  steuerVermietung: { titel: "Steuer-Report für Vermietung, Abschreibung und Anfahrten", eigenheim: false, vermietung: true },
  wissen: { titel: "Wissen zum Vermieten", eigenheim: false, vermietung: true },
  selbstnutzung: { titel: "Selbstnutzung eintragen", eigenheim: true, vermietung: false },
  steuerSelbst: { titel: "Steuer-Report für selbst genutzte Einheiten (§ 35a)", eigenheim: true, vermietung: false },
} as const satisfies Record<string, BereichAngabe>;

export type AnsichtBereich = keyof typeof ANSICHT_BEREICHE;

/** Ist der Bereich in dieser Ansicht zu sehen? */
export function zeigt(ansicht: Ansicht, bereich: AnsichtBereich): boolean {
  if (ansicht === "BEIDES") return true;
  return ANSICHT_BEREICHE[bereich][ansicht === "EIGENHEIM" ? "eigenheim" : "vermietung"];
}

/** Ansicht einer Person; ohne Angabe (Keys, Worker) „Beides“. */
export function ansichtVon(akteur: { nutzer: { ansicht?: Ansicht } }): Ansicht {
  return akteur.nutzer.ansicht ?? "BEIDES";
}

/** Abfrage für eine Seite: `const sichtbar = sichtbarFuer(akteur); sichtbar("mietkonto") && …` */
export function sichtbarFuer(akteur: { nutzer: { ansicht?: Ansicht } }): (bereich: AnsichtBereich) => boolean {
  const ansicht = ansichtVon(akteur);
  return (bereich) => zeigt(ansicht, bereich);
}

/** Prüfungen der Liste „Was noch fehlt“, die nur einen Bereich betreffen (Ids aus src/lib/einrichtung/pruefungen.ts). */
export const PRUEFUNG_BEREICH: Record<string, AnsichtBereich> = {
  eigentum: "mietverhaeltnisse", // gilt nur für vermietete Einheiten
  "mieter-email": "mietverhaeltnisse",
  kaution: "mietverhaeltnisse",
  "kaution-eingang": "mietverhaeltnisse",
  "kaution-buchungen": "mietverhaeltnisse",
  "mietvertrag-unterschrift": "mietvertraege",
  personen: "nebenkosten",
  fernablesung: "nebenkosten",
  "mietkonto-alt": "mietkonto",
  "mietbuchungen-ohne-mv": "mietkonto",
  abschreibung: "steuerVermietung",
  ruecklage: "steuerVermietung",
  bankverbindung: "mietbank",
};

/** Fehlt diese Prüfung in der Ansicht der Person? */
export function ohnePruefung(akteur: { nutzer: { ansicht?: Ansicht } }): (pruefung: string) => boolean {
  const sichtbar = sichtbarFuer(akteur);
  return (id) => id in PRUEFUNG_BEREICH && !sichtbar(PRUEFUNG_BEREICH[id]);
}

/** Punkte in „Als Nächstes“ (Quellen aus src/lib/als-naechstes/dringlichkeit.ts), die nur einen Bereich betreffen. */
export const QUELLE_BEREICH: Record<string, AnsichtBereich> = {
  // Eine Quelle je Zeile.
  rueckstand: "mietkonto",
  mahnfrist: "mietkonto",
  "kaution-offen": "mietkonto",
  "kaution-abrechnen": "mietkonto",
  nebenkosten: "nebenkosten",
  befristung: "mietverhaeltnisse",
  "unterschrift-fehlt": "mietvertraege",
  "unterschrift-verknuepfen": "mietvertraege",
  "mieterhoehung-frist": "mietanpassung",
  "index-uebernehmen": "mietanpassung",
  staffel: "mietanpassung",
  "interessent-angaben": "interessenten",
  "interessent-loeschen": "interessenten",
  "interessent-link-gesperrt": "interessenten",
  "interessent-link-ablauf": "interessenten",
};

/** Fehlt diese Quelle in der Ansicht der Person? */
export function ohneQuelle(akteur: { nutzer: { ansicht?: Ansicht } }): (quelle: string) => boolean {
  const sichtbar = sichtbarFuer(akteur);
  return (q) => q in QUELLE_BEREICH && !sichtbar(QUELLE_BEREICH[q]);
}

/** Gruppen des Adressbuchs (Ids aus src/lib/kontakte/adressbuch.ts), die nur einen Bereich betreffen. */
export const ADRESSGRUPPE_BEREICH: Record<string, AnsichtBereich> = {
  mieter: "mietverhaeltnisse",
  interessenten: "interessenten",
};

/** Seiten, die ganz zu einem Bereich gehören: Pfad mit „*“ für einen dynamischen Teil, Unterseiten inbegriffen. */
const SEITEN: { pfad: string; bereich: AnsichtBereich; abfrage?: [string, string] }[] = [
  { pfad: "/interessenten", bereich: "interessenten" },
  { pfad: "/neuvermietungen", bereich: "interessenten" },
  { pfad: "/mieter", bereich: "mietverhaeltnisse" },
  // Reiter am Mietverhältnis (Paket „mietreiter“) nennen ihren eigenen Bereich, die übrigen gehören zum Mietverhältnis.
  { pfad: "/mietverhaeltnisse/*", bereich: "mietkonto", abfrage: ["reiter", "geld"] },
  { pfad: "/mietverhaeltnisse/*", bereich: "mietvertraege", abfrage: ["reiter", "vertrag"] },
  { pfad: "/mietverhaeltnisse/*", bereich: "nebenkosten", abfrage: ["reiter", "abrechnungen"] },
  { pfad: "/mietverhaeltnisse", bereich: "mietverhaeltnisse" },
  { pfad: "/mietvertraege", bereich: "mietvertraege" },
  { pfad: "/aufhebungsvertraege", bereich: "mietvertraege" },
  { pfad: "/uebergaben", bereich: "uebergaben" },
  { pfad: "/wissen", bereich: "wissen" },
  { pfad: "/abrechnungen", bereich: "nebenkosten", abfrage: ["art", "NEBENKOSTEN"] },
  { pfad: "/abrechnungen/*/nebenkosten", bereich: "nebenkosten" },
  { pfad: "/wohnobjekte/*/hauskosten", bereich: "nebenkosten" },
  { pfad: "/wohnobjekte/*/umlageschluessel", bereich: "mietvertraege" },
  { pfad: "/wohnungen/*/expose", bereich: "expose" },
  { pfad: "/auswertungen", bereich: "steuerVermietung", abfrage: ["reiter", "ueberschuss"] },
  { pfad: "/auswertungen", bereich: "steuerVermietung", abfrage: ["reiter", "ausgaben"] },
  { pfad: "/auswertungen", bereich: "steuerVermietung", abfrage: ["reiter", "steuer"] },
  { pfad: "/wohnungen/*", bereich: "expose", abfrage: ["reiter", "expose"] },
];

/**
 * Bereich, zu dem eine Adresse als Ganzes gehört, sonst null. Der Rahmen zeigt damit den Hinweis „in Ihrer Ansicht ausgeblendet“.
 * Beispiel: „/abrechnungen“ mit art=NEBENKOSTEN → „nebenkosten“, ohne Angabe → null.
 */
export function bereichDerAdresse(pfad: string, suche: Pick<URLSearchParams, "get">): AnsichtBereich | null {
  const teile = pfad.split("/").filter(Boolean);
  const treffer = SEITEN.find((s) => {
    const muster = s.pfad.split("/").filter(Boolean);
    if (muster.length > teile.length || !muster.every((m, i) => m === "*" || m === teile[i])) return false;
    // Mit Suchparameter gilt die Zeile nur für die Seite selbst, nicht für Unterseiten.
    return !s.abfrage || (muster.length === teile.length && suche.get(s.abfrage[0]) === s.abfrage[1]);
  });
  return treffer?.bereich ?? null;
}
