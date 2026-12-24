// „ich“ oder „wir“ in Schreiben an Mieter (Paket „schreiben2“). Eine Stelle für alle Mustertexte: Jeder Satz mit dem Vermieter
// steht dort in beiden Formen und wird über `formWahl` gewählt. Reine Funktionen.
//
// Regeln:
// 1. Genau ein Vermieter, der eine natürliche Person ist → „ich“; mehrere Vermieter, eine Gesellschaft oder keiner → „wir“.
//    Zuerst gilt die Angabe „Person oder Gesellschaft“ am Eigentümer bzw. an den Angaben des Betreibers (`personenart`, Paket
//    „nacharbeit3“); nur ohne Angabe entscheidet der Name nach Regel 2. Beispiel: „Muster Bau“ mit Angabe „Person“ → ich;
//    „Vera Vermieter“ mit Angabe „Gesellschaft“ → wir.
// 2. Natürliche Person laut Name: Der Name besteht aus zwei bis sechs Wörtern (mit Titel), ohne Ziffern, ohne „und“, „&“ oder „/“ und
//    ohne ein Wort, das auf eine Firma, Gemeinschaft oder Verwaltung deutet. Im Zweifel „wir“ (klingt nie falsch).
//
// Beispiele: „Vera Vermieter“, „Dr. Anna von der Heide“ → ich; „Muster GbR“, „Eheleute Muster“, „Anna und Max Muster“,
// „Muster Immobilien“, „Muster“ → wir.

export type SchreibForm = "ich" | "wir";

export const PERSONENARTEN = ["PERSON", "GESELLSCHAFT"] as const;
export type Personenart = (typeof PERSONENARTEN)[number];
export const PERSONENART_TEXT: Record<Personenart, string> = { PERSON: "natürliche Person", GESELLSCHAFT: "Gesellschaft oder Gemeinschaft" };

/** Was für die Form zählt; `personenart` leer = nicht angegeben. */
export interface FormVermieter {
  name: string;
  personenart?: Personenart | null;
}

const FIRMA =
  /\b(gmbh|mbh|ag|kg|kgaa|ohg|gbr|ug|se|eg|e\.\s?v|e\.\s?k|ltd|llc|inc|co|wg|weg|verein|stiftung|genossenschaft|gesellschaft|holding|gruppe|partner|immobilien|grundbesitz|grundstücks?|hausbesitz|wohnbau|bau|invest|verwaltung|eheleute|familie|erben|gemeinde|stadt|landkreis|kirche|kirchengemeinde|eigentümer)\b|\w(gesellschaft|gemeinschaft|verwaltung|immobilien|genossenschaft|stiftung|verein|bau|besitz)\b/i;
const WORT = /^[\p{L}][\p{L}.'\u2019-]*$/u;

/** Regel 2. */
export function istNatuerlichePerson(name: string): boolean {
  const woerter = name.replace(/,/g, " ").trim().split(/\s+/).filter(Boolean);
  if (woerter.length < 2 || woerter.length > 6) return false;
  if (woerter.some((w) => !WORT.test(w) || w.toLowerCase() === "und")) return false;
  return !FIRMA.test(name);
}

/** Regel 1: die Angabe, sonst die Annahme nach dem Namen. */
export function geltendePersonenart(v: FormVermieter): Personenart {
  return v.personenart ?? (istNatuerlichePerson(v.name) ? "PERSON" : "GESELLSCHAFT");
}

/** Regel 1. */
export function schreibForm(vermieter: readonly FormVermieter[]): SchreibForm {
  return vermieter.length === 1 && geltendePersonenart(vermieter[0]) === "PERSON" ? "ich" : "wir";
}

/** Anzeige an Eigentümer und Betreiber: die Angabe bzw. was die App ohne Angabe annimmt, und die Folge. */
export function personenartAnzeige(v: FormVermieter): string {
  const folge = geltendePersonenart(v) === "PERSON" ? "Schreiben als alleiniger Vermieter mit „ich“" : "Schreiben mit „wir“";
  return v.personenart ? `${PERSONENART_TEXT[v.personenart]} – ${folge}` : `nicht angegeben – nach dem Namen angenommen: ${PERSONENART_TEXT[geltendePersonenart(v)]}, ${folge}`;
}

/** Wählt je Satz die passende Form: `const f = formWahl(form); f("ich bitte", "wir bitten")`. */
export function formWahl(form: SchreibForm): (ich: string, wir: string) => string {
  return (ich, wir) => (form === "ich" ? ich : wir);
}
