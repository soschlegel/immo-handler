// HTML einer E-Mail zu reinem Text entkernen. Das Ergebnis wird nur als Text gespeichert und angezeigt;
// HTML selbst wird nie gespeichert. Reine Funktion, bewusst ohne DOM: Skripte, Stile und Kopf fallen samt Inhalt
// weg, Blöcke werden zu Zeilenumbrüchen, alle übrigen Tags verschwinden, Entitäten werden dekodiert.

const BENANNT: Record<string, string> = {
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
  ndash: "–",
  mdash: "—",
  hellip: "…",
  bdquo: "„",
  ldquo: "“",
  rdquo: "”",
  lsquo: "‘",
  rsquo: "’",
  sbquo: "‚",
  laquo: "«",
  raquo: "»",
  copy: "©",
  reg: "®",
  shy: "",
  zwnj: "",
  zwj: "",
  middot: "·",
  bull: "•",
  sect: "§",
  deg: "°",
  eacute: "é",
  egrave: "è",
  agrave: "à",
  ccedil: "ç",
};

export function dekodiereEntitaeten(text: string): string {
  return text.replace(/&(#x[0-9a-f]{1,6}|#[0-9]{1,7}|[a-z][a-z0-9]{1,31});?/gi, (ganz, name: string) => {
    if (name[0] === "#") {
      const code = name[1] === "x" || name[1] === "X" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return "";
      return String.fromCodePoint(code);
    }
    return BENANNT[name] ?? ganz;
  });
}

const BLOCK = /<\/?(?:p|div|br|tr|li|ul|ol|h[1-6]|table|blockquote|section|article|header|footer|hr|pre|dt|dd)\b[^>]*>/gi;

export function htmlZuText(html: string): string {
  let t = html
    // Kommentare und bedingte Kommentare
    .replace(/<!--[\s\S]*?-->/g, "")
    // Elemente samt Inhalt, die nie Text sind
    .replace(/<(script|style|head|title|template|noscript|svg|object|iframe)\b[\s\S]*?<\/\1\s*>/gi, "")
    // nicht geschlossene Reste davon bis zum Ende
    .replace(/<(script|style|head|template|noscript)\b[\s\S]*$/gi, "")
    .replace(/<td\b[^>]*>/gi, " ")
    .replace(BLOCK, "\n")
    // alle übrigen Tags (auch img, a, Formulare) ohne Spur
    .replace(/<\/?[a-z!?][^>]*>/gi, "")
    // ein einzelnes „<“ ohne Ende bleibt Text; übrige spitze Klammern sind Text
    ;
  t = dekodiereEntitaeten(t);
  return t
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
