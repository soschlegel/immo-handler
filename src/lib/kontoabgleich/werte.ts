// Datum und Betrag aus Kontoauszügen lesen (Paket „konto“). Reine Funktionen, Geld in Cent, Datum um 00:00 UTC.
//
// Regeln:
// - Das Format wird je Datei über alle Werte einer Spalte bestimmt, nicht je Zelle: Es gilt das einzige Format, in
//   dem sich alle nicht leeren Werte lesen lassen. Passen mehrere (z. B. nur Tage ≤ 12 bei TT/MM und MM/TT, oder nur
//   „1.500“ bei deutschem und englischem Dezimalzeichen), ist das Format mehrdeutig: der Anwender wählt es aus –
//   die App rät nicht.
// - Datumsformate: TT.MM.JJJJ, TT.MM.JJ (20JJ), JJJJ-MM-TT, TT/MM/JJJJ, MM/TT/JJJJ.
// - Beträge: deutsch „1.234,56“ / „-386,65“ / „590“; englisch „1,234.56“ / „-386.65“. Vorzeichen vorn oder hinten
//   („386,65-“), auch U+2212; „€“, „EUR“ und Leerzeichen werden entfernt. Mehr als zwei Nachkommastellen sind kein
//   Geldbetrag. Ganze Zahlen ohne Trenner passen zu beiden Formaten.

export const DATUMS_FORMATE = ["TT.MM.JJJJ", "TT.MM.JJ", "JJJJ-MM-TT", "TT/MM/JJJJ", "MM/TT/JJJJ"] as const;
export type DatumsFormat = (typeof DATUMS_FORMATE)[number];
export const BETRAGS_FORMATE = ["de", "en"] as const;
export type BetragsFormat = (typeof BETRAGS_FORMATE)[number];
export const BETRAGS_FORMAT_TEXT: Record<BetragsFormat, string> = { de: "1.234,56 (Komma)", en: "1,234.56 (Punkt)" };

const MAX_CENT = 2_000_000_000;

function utc(j: number, m: number, t: number): Date | null {
  const d = new Date(Date.UTC(j, m - 1, t));
  if (d.getUTCFullYear() !== j || d.getUTCMonth() !== m - 1 || d.getUTCDate() !== t || j < 1990 || j > 2100) return null;
  return d;
}

/** Liest ein Datum im angegebenen Format; null, wenn es nicht passt. */
export function leseDatumIn(text: string, format: DatumsFormat): Date | null {
  const t = text.trim();
  let m: RegExpExecArray | null;
  switch (format) {
    case "TT.MM.JJJJ":
      m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(t);
      return m ? utc(+m[3], +m[2], +m[1]) : null;
    case "TT.MM.JJ":
      m = /^(\d{1,2})\.(\d{1,2})\.(\d{2})$/.exec(t);
      return m ? utc(2000 + +m[3], +m[2], +m[1]) : null;
    case "JJJJ-MM-TT":
      m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
      return m ? utc(+m[1], +m[2], +m[3]) : null;
    case "TT/MM/JJJJ":
      m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
      return m ? utc(+m[3], +m[2], +m[1]) : null;
    case "MM/TT/JJJJ":
      m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
      return m ? utc(+m[3], +m[1], +m[2]) : null;
  }
}

export type FormatWahl<F> = { art: "eindeutig"; format: F } | { art: "mehrdeutig"; formate: F[] } | { art: "keins" };

/** Datumsformat einer Spalte (siehe Dateikopf). */
export function erkenneDatumsformat(werte: readonly string[]): FormatWahl<DatumsFormat> {
  const belegt = werte.map((w) => w.trim()).filter(Boolean);
  if (belegt.length === 0) return { art: "keins" };
  const passend = DATUMS_FORMATE.filter((f) => belegt.every((w) => leseDatumIn(w, f) !== null));
  if (passend.length === 1) return { art: "eindeutig", format: passend[0] };
  if (passend.length === 0) return { art: "keins" };
  return { art: "mehrdeutig", formate: passend };
}

function bereinige(text: string): { zahl: string; negativ: boolean } | null {
  let t = text.replace(/\u2212/g, "-").replace(/€|EUR/gi, "").replace(/[\s\u00a0']/g, "");
  if (t === "") return null;
  let negativ = false;
  if (t.startsWith("-")) [negativ, t] = [true, t.slice(1)];
  else if (t.startsWith("+")) t = t.slice(1);
  else if (t.endsWith("-")) [negativ, t] = [true, t.slice(0, -1)];
  else if (t.endsWith("+")) t = t.slice(0, -1);
  return t === "" ? null : { zahl: t, negativ };
}

/** Liest einen Betrag in Cent (mit Vorzeichen) im angegebenen Format; null, wenn er nicht passt. */
export function leseBetragIn(text: string, format: BetragsFormat): number | null {
  const b = bereinige(text);
  if (!b) return null;
  const [tausend, dezimal] = format === "de" ? [".", ","] : [",", "."];
  const esc = (c: string) => (c === "." ? "\\." : c);
  const muster = new RegExp(`^(\\d{1,3}(?:${esc(tausend)}\\d{3})+|\\d+)(?:${esc(dezimal)}(\\d{1,2}))?$`);
  const m = muster.exec(b.zahl);
  if (!m) return null;
  const ganz = Number(m[1].split(tausend).join(""));
  const cent = ganz * 100 + Number((m[2] ?? "").padEnd(2, "0") || "0");
  if (!Number.isSafeInteger(cent) || cent > MAX_CENT) return null;
  return b.negativ ? -cent : cent;
}

/** Betragsformat einer Spalte (siehe Dateikopf). Sind alle Werte ganze Zahlen, gilt „de“. */
export function erkenneBetragsformat(werte: readonly string[]): FormatWahl<BetragsFormat> {
  const belegt = werte.map((w) => w.trim()).filter(Boolean);
  if (belegt.length === 0) return { art: "keins" };
  const passend = BETRAGS_FORMATE.filter((f) => belegt.every((w) => leseBetragIn(w, f) !== null));
  if (passend.length === 1) return { art: "eindeutig", format: passend[0] };
  if (passend.length === 0) return { art: "keins" };
  // beide passen: nur wenn alle Werte gleich gelesen werden, ist es egal
  const gleich = belegt.every((w) => leseBetragIn(w, "de") === leseBetragIn(w, "en"));
  return gleich ? { art: "eindeutig", format: "de" } : { art: "mehrdeutig", formate: [...passend] };
}
