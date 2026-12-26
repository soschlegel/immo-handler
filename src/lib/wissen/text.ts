// Text der Wissens-Artikel und der eigenen Notizen (Paket „wissen“). Reine Funktionen ohne React: Sie zerlegen in Blöcke und Teile, die
// die Oberfläche als Text ausgibt (src/components/wissen/wissen-text.tsx). HTML gibt es nirgends.
//
// - Artikel (eigene Texte im Repository): Absätze, Listen mit „- “, `**fett**`, `[Text](/pfad)` nur für Seiten der App.
// - Notizen (Freitext): Absätze mit Zeilenumbrüchen, Listen mit „- “ oder „* “; Adressen mit http(s):// werden zu Links, sonst nichts.

import { formatiereDatum, leseDatum } from "@/lib/datum";
import { WISSEN_HINWEIS, WISSEN_THEMEN, type WissenArtikel } from "./typ";

export type Block = { art: "absatz"; zeilen: string[] } | { art: "liste"; punkte: string[] };

/** Zerlegt in Absätze und Listen; Zeilen eines Absatzes bleiben getrennt. */
export function bloecke(text: string): Block[] {
  const aus: Block[] = [];
  let letzter: Block | null = null;
  for (const roh of text.split(/\r?\n/)) {
    const zeile = roh.trim();
    if (!zeile) {
      letzter = null;
      continue;
    }
    const punkt = /^[-*]\s+(.+)$/.exec(zeile)?.[1];
    if (punkt !== undefined) {
      if (letzter?.art === "liste") letzter.punkte.push(punkt);
      else aus.push((letzter = { art: "liste", punkte: [punkt] }));
    } else if (letzter?.art === "absatz") letzter.zeilen.push(zeile);
    else aus.push((letzter = { art: "absatz", zeilen: [zeile] }));
  }
  return aus;
}

export type Teil = { art: "text" | "fett"; text: string } | { art: "link"; text: string; href: string };

const ARTIKEL_TEIL = /\*\*([^*]+)\*\*|\[([^\]]+)\]\((\/(?!\/)[^\s)]*)\)/g;

/** „§ 551 Abs. 1 Satz 2“ bricht nicht zwischen Zeichen und Zahl um (geschütztes Leerzeichen). */
export function mitFestenZahlen(zeile: string): string {
  return zeile.replace(/(§|Abs\.|Satz|Nr\.) (?=\d)/g, "$1\u00a0");
}

/** Teile einer Zeile eines Artikels. */
export function artikelTeile(zeile: string): Teil[] {
  const teile: Teil[] = [];
  let ab = 0;
  for (const m of zeile.matchAll(ARTIKEL_TEIL)) {
    if (m.index > ab) teile.push({ art: "text", text: zeile.slice(ab, m.index) });
    teile.push(m[1] !== undefined ? { art: "fett", text: m[1] } : { art: "link", text: m[2], href: m[3] });
    ab = m.index + m[0].length;
  }
  if (ab < zeile.length) teile.push({ art: "text", text: zeile.slice(ab) });
  return teile;
}

/** Teile einer Zeile einer Notiz: nur http- und https-Adressen werden zu Links; Satzzeichen am Ende gehören nicht dazu. */
export function notizTeile(zeile: string): Teil[] {
  const teile: Teil[] = [];
  let ab = 0;
  for (const m of zeile.matchAll(/https?:\/\/[^\s<>"]+/gi)) {
    let adresse = m[0].replace(/[.,;:!?'’“”»]+$/, "");
    // Schließende Klammer nur mitnehmen, wenn sie in der Adresse geöffnet wurde.
    while (adresse.endsWith(")") && adresse.split(")").length > adresse.split("(").length) adresse = adresse.slice(0, -1).replace(/[.,;:!?]+$/, "");
    if (!URL.canParse(adresse)) continue;
    if (m.index > ab) teile.push({ art: "text", text: zeile.slice(ab, m.index) });
    teile.push({ art: "link", text: adresse, href: adresse });
    ab = m.index + adresse.length;
  }
  if (ab < zeile.length) teile.push({ art: "text", text: zeile.slice(ab) });
  return teile;
}

/** Artikeltext ohne Auszeichnung (Suche, Schnittstellen). */
export function ohneAuszeichnung(text: string): string {
  return text.replace(ARTIKEL_TEIL, (_, fett?: string, link?: string) => fett ?? link ?? "");
}

const datum = (iso: string) => formatiereDatum(leseDatum(iso));

/** Suchtext eines Artikels: Kurzfassung, Überschriften und Text. */
export function suchText(a: WissenArtikel): string {
  return [a.kurz, ...a.abschnitte.flatMap((x) => [x.titel, ohneAuszeichnung(x.text).replace(/^- /gm, "")])].join("\n");
}

/** Ganzer Artikel als Text mit Hinweis, Stand und Quellen (REST, MCP). */
export function alsText(a: WissenArtikel): string {
  return [
    a.titel,
    `${WISSEN_THEMEN.find((t) => t.id === a.thema)!.titel} · Stand ${datum(a.stand)}`,
    WISSEN_HINWEIS,
    a.kurz,
    ...a.abschnitte.map((x) => `${x.titel}\n${ohneAuszeichnung(x.text)}`),
    `Quellen\n${a.quellen.map((q) => `- ${q.bezeichnung}, ${q.fundstelle}; ${q.adresse}, gelesen am ${datum(q.gelesenAm)}`).join("\n")}`,
  ].join("\n\n");
}
