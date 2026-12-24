// „ich“ oder „wir“ in Schreiben an Mieter (Paket „schreiben2“). Eine Stelle für alle Mustertexte: Jeder Satz mit dem Vermieter
// steht dort in beiden Formen und wird über `formWahl` gewählt. Reine Funktionen.
//
// Regeln:
// 1. Genau ein Vermieter, der eine natürliche Person ist → „ich“; mehrere Vermieter, eine Gesellschaft oder keiner → „wir“.
// 2. Natürliche Person: Der Name besteht aus zwei bis sechs Wörtern (mit Titel), ohne Ziffern, ohne „und“, „&“ oder „/“ und
//    ohne ein Wort, das auf eine Firma, Gemeinschaft oder Verwaltung deutet. Im Zweifel „wir“ (klingt nie falsch).
//
// Beispiele: „Vera Vermieter“, „Dr. Anna von der Heide“ → ich; „Muster GbR“, „Eheleute Muster“, „Anna und Max Muster“,
// „Muster Immobilien“, „Muster“ → wir.

export type SchreibForm = "ich" | "wir";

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

/** Regel 1. */
export function schreibForm(vermieter: readonly { name: string }[]): SchreibForm {
  return vermieter.length === 1 && istNatuerlichePerson(vermieter[0].name) ? "ich" : "wir";
}

/** Wählt je Satz die passende Form: `const f = formWahl(form); f("ich bitte", "wir bitten")`. */
export function formWahl(form: SchreibForm): (ich: string, wir: string) => string {
  return (ich, wir) => (form === "ich" ? ich : wir);
}
