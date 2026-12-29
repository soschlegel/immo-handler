// Rangfolge der Suche (Paket „suche“): Ziele – Einheiten, Wohnobjekte, Mieter, Interessenten, Kontakte – stehen vor Texten wie
// Dokumenten und E-Mails, und je genauer der Name zur Eingabe passt, desto weiter oben. Reine Funktionen.

/** Quellen, die zu einem Ort oder einer Person führen, in ihrer Reihenfolge bei gleich gutem Treffer. */
export const ZIEL_QUELLEN = [
  "wohnungen",
  "wohnobjekte",
  "mieter",
  "interessenten",
  "kontakte",
  "hausverwaltungen",
  "eigentuemer",
] as const;

export const istZielQuelle = (name: string): boolean => (ZIEL_QUELLEN as readonly string[]).includes(name);

/** Für den Vergleich: klein, Umlaute aufgelöst („ä“ wie „ae“), Satzzeichen als Leerzeichen. */
export function vergleichsform(text: string): string {
  return text
    .toLowerCase()
    .replaceAll("ä", "ae")
    .replaceAll("ö", "oe")
    .replaceAll("ü", "ue")
    .replaceAll("ß", "ss")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export const vergleichsWoerter = (text: string): string[] => vergleichsform(text).split(" ").filter(Boolean);

/**
 * Wie gut ein Name zur Eingabe passt: 4 = derselbe Name („WE 1“, auch „we1“), 3 = jedes Wort der Eingabe steht als ganzes Wort darin
 * („Demir“ in „Elif Demir“), 2 = jedes Wort beginnt ein Wort des Namens („WE 1“ in „WE 12“), 1 = nur mitten im Wort, 0 = nicht im Namen.
 */
export function namensStufe(name: string, anfrage: string): 0 | 1 | 2 | 3 | 4 {
  const gesucht = vergleichsWoerter(anfrage);
  const worte = vergleichsWoerter(name);
  if (gesucht.length === 0 || worte.length === 0) return 0;
  const ganz = worte.join("");
  if (gesucht.join("") === ganz) return 4;
  if (gesucht.every((g) => worte.includes(g))) return 3;
  if (gesucht.every((g) => worte.some((w) => w.startsWith(g)))) return 2;
  return gesucht.every((g) => ganz.includes(g)) ? 1 : 0;
}

interface GruppeMitTitel {
  quelle: string;
  treffer: { titel: string }[];
}

const besteStufe = (g: GruppeMitTitel, anfrage: string) => Math.max(0, ...g.treffer.map((t) => namensStufe(t.titel, anfrage)));

/**
 * Reihenfolge der Gruppen auf der Suchseite: erst die Ziele, das mit dem besten Namen zuerst, dann die Texte. Bei Gleichstand gilt die
 * Reihenfolge von `ZIEL_QUELLEN` bzw. die bisherige.
 */
export function ordneGruppen<G extends GruppeMitTitel>(anfrage: string, gruppen: readonly G[]): G[] {
  const platz = (g: G) => (ZIEL_QUELLEN as readonly string[]).indexOf(g.quelle);
  const ziele = gruppen
    .filter((g) => platz(g) >= 0)
    .map((g) => ({ g, stufe: besteStufe(g, anfrage) }))
    .sort((a, b) => b.stufe - a.stufe || platz(a.g) - platz(b.g))
    .map((x) => x.g);
  return [...ziele, ...gruppen.filter((g) => platz(g) < 0)];
}

/** Ein Treffer der Vorschläge: Name, Quelle und Rang aus der Datenbank. */
export interface ZielTreffer {
  quelle: string;
  titel: string;
  rang: number;
  link: string;
  /** beendete Vorgänge nach den laufenden */
  nachrangig?: boolean;
}

/** Vorschläge über alle Ziel-Quellen in einer Liste, je Adresse einmal (zwei Mieter eines Mietverhältnisses). */
export function ordneZiele<T extends ZielTreffer>(anfrage: string, treffer: readonly T[], anzahl: number): T[] {
  const platz = (t: T) => (ZIEL_QUELLEN as readonly string[]).indexOf(t.quelle);
  const gesehen = new Set<string>();
  return treffer
    .map((t, nr) => ({ t, nr, stufe: namensStufe(t.titel, anfrage) }))
    .sort((a, b) => b.stufe - a.stufe || Number(a.t.nachrangig ?? false) - Number(b.t.nachrangig ?? false) || platz(a.t) - platz(b.t) || b.t.rang - a.t.rang || a.nr - b.nr)
    .map((x) => x.t)
    .filter((t) => !gesehen.has(t.link) && gesehen.add(t.link))
    .slice(0, anzahl);
}

/**
 * Stehen die gefundenen Funktionen vor den Zielen? Ja, wenn die Eingabe eine Funktion gut trifft („Schlüssel“) und nichts genau so heißt
 * und kein Ort, Mieter oder Interessent das Wort im Namen trägt. Bei Firmen genügt das nicht: „Schlüssel-Notdienst Kern“ steht dahinter.
 */
export function funktionenZuerst(anfrage: string, ziele: readonly { quelle: string; titel: string }[], funktionGenau: boolean): boolean {
  return funktionGenau && !ziele.some((z) => namensStufe(z.titel, anfrage) >= (VOR_FUNKTIONEN.has(z.quelle) ? 3 : 4));
}
const VOR_FUNKTIONEN = new Set(["wohnungen", "wohnobjekte", "mieter", "interessenten"]);

/** Nennt ein Treffer den gesuchten Namen, zählen nur solche: „Schlüssel WE 1“ soll nicht auch zur „WE 2“ im 1. OG springen. */
export function nurGenannte<T extends { titel: string }>(anfrage: string, treffer: readonly T[]): T[] {
  const genau = treffer.filter((t) => namensStufe(t.titel, anfrage) >= 3);
  return genau.length > 0 ? genau : [...treffer];
}
