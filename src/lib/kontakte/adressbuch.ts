// Adressbuch (Paket „kontakte“): Zeilen verschiedener Quellen vereinheitlichen, filtern, durchsuchen, sortieren und in Seiten
// teilen. Reine Funktionen; geladen wird je Quelle mit deren eigenen Sichtregeln in src/server/dienste/adressbuch.ts.
//
// Warum im Speicher statt per UNION: Jede Quelle liefert schon beim Laden nur, was die Person am Ursprung auch sieht – samt
// leer gelassener Felder (fremde Eigentümer nur mit Namen). Suche, Zählung und Seiten rechnen danach auf genau diesen Zeilen;
// ein verborgenes Feld kann also auch über die Suche nicht verraten werden. Gekürzt wird nichts: `gesamt` zählt alle Treffer.
//
// Eine weitere Quelle (z. B. Interessenten): eine Art in ADRESS_ARTEN, eine Zeile in ART_GRUPPEN und eine Lade-Funktion im
// Dienst. Filter, Suche, Sortierung, Seiten, REST und MCP folgen von selbst.

import { KONTAKT_ROLLE_BEZEICHNUNG, KONTAKT_ROLLEN } from "@/lib/kontakt-rolle";
import { nachnameZuerst, suchform, vergleicheText } from "@/lib/listen";
import type { MietStatus } from "@/lib/zeitraum";
import { gewerkeText } from "./gewerk";
import { telefonZiffern } from "./telefon";

/** Art einer Zeile: eigene Tabellen und die Rollen der Kontakte. */
export const ADRESS_ARTEN = ["MIETER", "INTERESSENT", "EIGENTUEMER", "HAUSVERWALTUNG", ...KONTAKT_ROLLEN] as const;
export type AdressArt = (typeof ADRESS_ARTEN)[number];

/** Kurze Bezeichnung für das Abzeichen. */
export const ADRESS_ART_TEXT: Record<AdressArt, string> = {
  MIETER: "Mieter",
  INTERESSENT: "Interessent",
  EIGENTUEMER: "Eigentümer",
  HAUSVERWALTUNG: "Hausverwaltung",
  ...KONTAKT_ROLLE_BEZEICHNUNG,
  VERWALTUNGSBEIRAT: "Verwaltungsbeirat",
};

export const ART_GRUPPEN = [
  { id: "mieter", titel: "Mieter", arten: ["MIETER"] },
  { id: "interessenten", titel: "Interessenten", arten: ["INTERESSENT"] },
  { id: "angehoerige", titel: "Bürgen und Angehörige", arten: ["BUERGE", "BETREUER", "ANGEHOERIGE", "ANSPRECHPARTNER"] },
  { id: "handwerker", titel: "Handwerker, Hausmeister und Versorger", arten: ["HANDWERKER", "HAUSMEISTER", "VERSORGER"] },
  { id: "verwaltung", titel: "Verwaltung und Eigentümer", arten: ["HAUSVERWALTUNG", "WEG_VERWALTUNG", "MIETVERWALTUNG", "VERWALTUNGSBEIRAT", "EIGENTUEMER"] },
  { id: "sonstige", titel: "Sonstige", arten: ["SONSTIGE"] },
] as const satisfies readonly { id: string; titel: string; arten: readonly AdressArt[] }[];
export type ArtGruppe = (typeof ART_GRUPPEN)[number]["id"];

export interface AdressOrt {
  text: string;
  /** Seite des Orts; null, wenn die Person dort keine Seite öffnen kann */
  href: string | null;
}

export interface AdressZeile {
  /** eindeutig über alle Quellen, z. B. „mieter:abc“ */
  schluessel: string;
  /** Id am Ursprung */
  id: string;
  art: AdressArt;
  name: string;
  firma: string | null;
  bezeichnung: string | null;
  telefon: string | null;
  mobil: string | null;
  email: string | null;
  orte: AdressOrt[];
  /** Kontakt, der für alle Objekte gilt; `orte` nennt zusätzliche Zuordnungen */
  allgemein: boolean;
  /** Stand des Mietverhältnisses bei Mietern und Kontakten an einem Mietverhältnis, sonst null */
  stand: MietStatus | null;
  gewerke: string[];
  bevorzugt: boolean;
  /** Seite am Ursprung, dort wird gepflegt */
  href: string;
}

export interface AdressFilter {
  /** leer = alle */
  arten?: readonly AdressArt[];
  suche?: string;
  /** auch Mieter, deren Mietverhältnis beendet ist (künftige stehen immer in der Liste) */
  fruehere?: boolean;
}

/** Liest Gruppen („handwerker“) und einzelne Arten („HANDWERKER“, „mieter“); Unbekanntes kommt in `unbekannt`. */
export function leseArten(werte: readonly string[]): { arten: AdressArt[]; unbekannt: string[] } {
  const arten = new Set<AdressArt>();
  const unbekannt: string[] = [];
  for (const roh of werte.flatMap((w) => w.split(","))) {
    const w = roh.trim();
    if (!w) continue;
    const gruppe = ART_GRUPPEN.find((g) => g.id === w.toLowerCase());
    const art = ADRESS_ARTEN.find((a) => a === w.toUpperCase());
    // „mieter“ ist Gruppe und Art zugleich; groß geschrieben meint „HANDWERKER“ nur die eine Rolle.
    if (gruppe && w !== w.toUpperCase()) gruppe.arten.forEach((a) => arten.add(a));
    else if (art) arten.add(art);
    else unbekannt.push(w);
  }
  return { arten: ADRESS_ARTEN.filter((a) => arten.has(a)), unbekannt };
}

/** Angezeigter Name: Name, sonst Firma. */
export function adressName(z: Pick<AdressZeile, "name" | "firma">): string {
  return z.name || z.firma || "ohne Namen";
}

function baueSuche(suche: string): ((z: AdressZeile) => boolean) | null {
  const worte = suchform(suche).split(/\s+/).filter(Boolean);
  if (worte.length === 0) return null;
  // Sieht die ganze Eingabe wie eine Nummer aus, zählt sie als solche: „0171 555-12“ findet „+49 171 55512“.
  const nummer = /^[\d\s()+/.-]+$/.test(suche.trim()) ? telefonZiffern(suche) : "";
  return (z) => {
    if (nummer.length >= 3 && [z.telefon, z.mobil].some((n) => n !== null && telefonZiffern(n).includes(nummer))) return true;
    const text = suchform([z.name, z.firma, z.bezeichnung, z.email, z.telefon, z.mobil, gewerkeText(z.gewerke)].filter(Boolean).join(" "));
    return worte.every((w) => text.includes(w));
  };
}

const sortierName = (z: AdressZeile) => (z.name ? nachnameZuerst(z.name) : (z.firma ?? ""));

/**
 * Filtert, sucht und sortiert nach Name (Nachname zuerst, wie die Liste der Mieter; danach Art und Schlüssel, damit Seiten
 * stabil sind). `ausgeblendet`: frühere Mieter, die alle übrigen Filter erfüllen, aber nicht gezeigt werden.
 */
export function stelleAdressbuchZusammen(quellen: readonly (readonly AdressZeile[])[], f: AdressFilter): { zeilen: AdressZeile[]; ausgeblendet: number } {
  const passt = baueSuche(f.suche ?? "");
  const treffer: { z: AdressZeile; name: string }[] = [];
  let ausgeblendet = 0;
  for (const z of quellen.flat()) {
    if (f.arten?.length && !f.arten.includes(z.art)) continue;
    if (passt && !passt(z)) continue;
    if (!f.fruehere && z.art === "MIETER" && z.stand === "frueher") ausgeblendet++;
    else treffer.push({ z, name: sortierName(z) });
  }
  treffer.sort(
    (a, b) => vergleicheText(a.name, b.name) || ADRESS_ARTEN.indexOf(a.z.art) - ADRESS_ARTEN.indexOf(b.z.art) || (a.z.schluessel < b.z.schluessel ? -1 : 1),
  );
  return { zeilen: treffer.map((t) => t.z), ausgeblendet };
}
