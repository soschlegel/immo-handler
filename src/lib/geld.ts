// Geldbeträge: Eingabe in Euro im deutschen Format, Speicherung als ganze Cent. Reine Funktionen.

const MAX_CENT = 2_000_000_000; // passt sicher in ein Postgres-Int

/**
 * Liest einen Euro-Betrag im deutschen Format und gibt ganze Cent zurück, oder null, wenn ungültig.
 * Erlaubt: „1.234,56“, „1234,5“, „850“, „850 €“, „1.234“ (Tausenderpunkt), „850.50“ (Punkt als Komma,
 * wenn danach höchstens zwei Ziffern folgen und es kein Tausenderpunkt sein kann). Keine negativen Beträge.
 */
export function leseEuro(eingabe: string): number | null {
  const text = eingabe.replace(/€/g, "").replace(/[\s ]/g, "");
  if (text === "") return null;

  let ganz: string;
  let nachkomma = "";

  if (text.includes(",")) {
    const m = /^(\d{1,3}(?:\.\d{3})+|\d+),(\d{1,2})$/.exec(text);
    if (!m) return null;
    ganz = m[1].replace(/\./g, "");
    nachkomma = m[2];
  } else if (/^\d{1,3}(?:\.\d{3})+$/.test(text)) {
    ganz = text.replace(/\./g, "");
  } else {
    const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text);
    if (!m) return null;
    ganz = m[1];
    nachkomma = m[2] ?? "";
  }

  const cent = Number(ganz) * 100 + Number(nachkomma.padEnd(2, "0") || "0");
  if (!Number.isSafeInteger(cent) || cent > MAX_CENT) return null;
  return cent;
}

const ZAHL = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Geschütztes Leerzeichen vor „€“ bzw. „%“, echtes Minuszeichen (U+2212) bei negativen Werten. */
export const GESCHUETZT = "\u00a0";
export const MINUS = "\u2212";

/**
 * Cent → „1.234,56 €“ zur Anzeige in Oberfläche und PDFs (Paket „pflege3“: eine Schreibweise überall): Tausenderpunkt,
 * zwei Nachkommastellen, geschütztes Leerzeichen vor „€“, „−“ (U+2212) bei negativen Beträgen; ohne Intl, damit
 * Server, Browser und Tests gleich formatieren. Nicht für CSV und Maschinenlesbares (dort Cent als Zahl).
 */
export function euroText(cent: number): string {
  const betrag = Math.abs(cent);
  const ganz = String(Math.floor(betrag / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${cent < 0 ? MINUS : ""}${ganz},${String(betrag % 100).padStart(2, "0")}${GESCHUETZT}€`;
}

/** Wie `euroText`, leer bei null. */
export function formatiereEuro(cent: number | null | undefined): string {
  if (cent === null || cent === undefined) return "";
  return euroText(cent);
}

/** Cent als Vorbelegung für ein Eingabefeld, z. B. „1.234,56“ (ohne €). Leer bei null. */
export function centZuEingabe(cent: number | null | undefined): string {
  if (cent === null || cent === undefined) return "";
  return ZAHL.format(cent / 100);
}

/** Frühere Namen (Hinweise im Kaufrechner `euro`, Belegübersicht `centText`): dieselbe Schreibweise. */
export const centText = euroText;
