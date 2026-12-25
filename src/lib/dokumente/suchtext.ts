// Text zum Vergleichen und Suchen: klein, ohne Akzente und Umlautpunkte, „ß“ als „ss“; Unterstriche, Striche und
// Schrägstriche zählen als Leerzeichen.

export function suchtext(text: string): string {
  return text
    .toLowerCase()
    .replaceAll("ß", "ss")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[_·/,:;–—-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
