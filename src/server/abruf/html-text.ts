// HTML einer abgerufenen Anzeige → reiner Text (Paket „kauf2“). Reine Funktionen, ohne DOM und ohne Ausführung:
// Skripte, Styles, `noscript`, `template`, `svg`, `iframe`, `object`, Kommentare werden samt Inhalt entfernt, übrige
// Tags durch Leerzeichen bzw. Zeilenumbrüche ersetzt, Zeichen-Entitäten aufgelöst. Bilder und andere Quellen werden
// nie nachgeladen (es gibt nur den Text). Das Ergebnis ist Inhalt Dritter und wird nie als HTML angezeigt.

/** Höchstlänge des gespeicherten Texts (Zeichen). */
export const MAX_TEXT = 200_000;
/** Weniger verwertbarer Text gilt als Sperr- oder Leerseite. */
export const MIN_TEXT = 300;

const ENTITAETEN: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  auml: "ä",
  ouml: "ö",
  uuml: "ü",
  Auml: "Ä",
  Ouml: "Ö",
  Uuml: "Ü",
  szlig: "ß",
  euro: "€",
  sup2: "²",
  ndash: "–",
  mdash: "—",
  bdquo: "„",
  ldquo: "“",
  rdquo: "”",
  middot: "·",
};

function entitaeten(text: string): string {
  return text.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z0-9]{2,8});/gi, (ganz, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : " ";
    }
    return ENTITAETEN[e] ?? ganz;
  });
}

const BLOCK = /<\/?(p|div|br|li|ul|ol|tr|table|section|article|h[1-6]|dt|dd|dl|header|footer|main|aside|nav|td|th)\b[^>]*>/gi;

export function htmlZuText(html: string): string {
  let t = html.slice(0, 5_000_000);
  t = t.replace(/<!--[\s\S]*?-->/g, " ");
  t = t.replace(/<(script|style|noscript|template|svg|iframe|object|embed|canvas|head)\b[\s\S]*?<\/\1\s*>/gi, " ");
  t = t.replace(/<(script|style|noscript|template|svg|iframe|object|embed|canvas)\b[^>]*\/?>/gi, " ");
  const titel = /<title\b[^>]*>([\s\S]*?)<\/title\s*>/i.exec(html)?.[1] ?? "";
  t = t.replace(BLOCK, "\n");
  t = t.replace(/<[^>]*>/g, " ");
  t = entitaeten(t);
  t = t
    .replace(/\u0000/g, "")
    .replace(/[ \t\f\v\u00a0]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const kopf = entitaeten(titel.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
  const ganz = kopf && !t.startsWith(kopf) ? `${kopf}\n\n${t}` : t;
  return ganz.slice(0, MAX_TEXT);
}

const SPERR_MERKMALE = [
  /captcha/i,
  /cf-chl|cf_chl|challenge-platform|cf-browser-verification/i,
  /ich bin kein roboter|i am not a robot|are you a robot|bist du ein mensch|sind sie ein mensch/i,
  /access denied|zugriff verweigert|request blocked|unusual traffic|ungewöhnlichen datenverkehr/i,
  /enable javascript and cookies|javascript aktivieren/i,
  /px-captcha|perimeterx|datadome|distil_r_captcha|incapsula|akamai bot manager/i,
];

/** Sieht die Seite nach Bot-Schutz oder Sperrseite aus (oder fehlt verwertbarer Text)? */
export function wirktGesperrt(html: string, text: string): boolean {
  if (text.length < MIN_TEXT) return true;
  return text.length < 2_000 && SPERR_MERKMALE.some((m) => m.test(html));
}
