// Schlüssel einer Einheit (Paket „schluessel“): Art und Anzahl, gepflegt an der Einheit. Einzige Stelle für Form, Grenzen und Prüfung; reine
// Funktionen.
//
// Regeln:
// 1. Höchstens 20 Arten wie in den Vertragsangaben und im Übergabeprotokoll. Text und Anzahl gelten in der engeren Grenze beider (80 Zeichen,
//    1–99), damit jeder Eintrag der Einheit in beide passt.
// 2. Jede Art steht einmal (Groß- und Kleinschreibung egal). Zeilen ohne Art und Anzahl entfallen.
// 3. Die Liste ist ein Vorschlag: Neue Vertragsbedingungen, Mietverträge und Übergabeprotokolle beginnen damit und bleiben für sich änderbar.
//    Ist an der Einheit etwas gepflegt, geht es dem letzten Vertrag vor.
// 4. In einem angelegten Vertragsentwurf bietet die App den Stand der Einheit an, solange er abweicht (`schluesselWeichenAb`); übernommen wird er
//    nur auf Klick.

export const MAX_SCHLUESSEL = 20;
export const MAX_SCHLUESSEL_ART = 80;
export const MAX_SCHLUESSEL_ANZAHL = 99;

export type Schluesselangabe = { art: string; anzahl: number };
export interface SchluesselFehler {
  pfad: (string | number)[];
  text: string;
}

const kern = (art: string) => art.trim().toLocaleLowerCase("de");

/** Anzahl als Zahl oder Text („2“); null = nicht lesbar oder außerhalb von 1–99 */
function leseAnzahl(wert: unknown): number | null {
  const n = typeof wert === "number" ? wert : typeof wert === "string" && /^\s*\d{1,3}\s*$/.test(wert) ? Number(wert) : NaN;
  return Number.isInteger(n) && n >= 1 && n <= MAX_SCHLUESSEL_ANZAHL ? n : null;
}

/** Prüft eine Eingabe (Formular, REST, MCP); null und undefined = keine Schlüssel. Die Fehlerpfade nennen die Zeile der Eingabe. */
export function pruefeSchluessel(eingabe: unknown): { liste: Schluesselangabe[]; fehler: SchluesselFehler[] } {
  if (eingabe === null || eingabe === undefined) return { liste: [], fehler: [] };
  if (!Array.isArray(eingabe)) return { liste: [], fehler: [{ pfad: [], text: "Bitte eine Liste von Schlüsseln angeben." }] };
  const liste: Schluesselangabe[] = [];
  const fehler: SchluesselFehler[] = [];
  const gesehen = new Set<string>();
  eingabe.forEach((zeile: unknown, i) => {
    const z = (typeof zeile === "object" && zeile !== null ? zeile : {}) as Record<string, unknown>;
    const art = typeof z.art === "string" ? z.art.trim() : "";
    const ohneAnzahl = z.anzahl === undefined || z.anzahl === null || (typeof z.anzahl === "string" && !z.anzahl.trim());
    if (!art && ohneAnzahl) return;
    const anzahl = leseAnzahl(z.anzahl);
    const vorher = fehler.length;
    if (!art) fehler.push({ pfad: [i, "art"], text: "Bitte die Art des Schlüssels angeben." });
    else if (art.length > MAX_SCHLUESSEL_ART) fehler.push({ pfad: [i, "art"], text: `Höchstens ${MAX_SCHLUESSEL_ART} Zeichen.` });
    else if (gesehen.has(kern(art))) fehler.push({ pfad: [i, "art"], text: "Diese Schlüsselart steht schon in der Liste." });
    if (anzahl === null) fehler.push({ pfad: [i, "anzahl"], text: `Bitte eine Anzahl von 1 bis ${MAX_SCHLUESSEL_ANZAHL} angeben.` });
    gesehen.add(kern(art));
    if (fehler.length === vorher) liste.push({ art, anzahl: anzahl! });
  });
  if (liste.length > MAX_SCHLUESSEL) fehler.push({ pfad: [], text: `Höchstens ${MAX_SCHLUESSEL} Schlüsselarten.` });
  return { liste, fehler };
}

/** Gespeichertes bzw. fremde Liste (Vertrag, Protokoll) nachsichtig lesen: Was nicht passt (z. B. ohne Anzahl), fällt weg. */
export function leseSchluesselliste(json: unknown): Schluesselangabe[] {
  return pruefeSchluessel(json).liste.slice(0, MAX_SCHLUESSEL);
}

/** Zeilen für die Vertragsangaben (`mietsache.schluessel`), dort steht die Anzahl als Text */
export function alsVertragsschluessel(liste: readonly Schluesselangabe[]): { art: string; anzahl: string }[] {
  return liste.map(({ art, anzahl }) => ({ art, anzahl: String(anzahl) }));
}

/** Stehen in den Vertragsangaben andere Schlüssel als an der Einheit? Reihenfolge und Schreibweise egal; eine unvollständige Zeile zählt als Abweichung. */
export function schluesselWeichenAb(vertrag: readonly { art: string; anzahl: string }[], einheit: readonly { art: string; anzahl: string }[]): boolean {
  const zeilen = (l: readonly { art: string; anzahl: string }[]) =>
    l
      .filter((s) => s.art.trim() || s.anzahl.trim())
      .map((s) => `${kern(s.art)}|${leseAnzahl(s.anzahl) ?? s.anzahl.trim()}`)
      .sort();
  return JSON.stringify(zeilen(vertrag)) !== JSON.stringify(zeilen(einheit));
}

/** „Haustür: 2, Keller: 1“ */
export function schluesselText(liste: readonly Schluesselangabe[]): string {
  return liste.map(({ art, anzahl }) => `${art}: ${anzahl}`).join(", ");
}
