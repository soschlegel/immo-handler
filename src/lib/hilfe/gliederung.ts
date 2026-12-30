// Gliederung der Hilfe-Seite (Paket „Hilfe und App-Installation“): Gruppen, Zuordnung, Volltext und Filter.
// Reine Funktionen; die Abschnitte selbst liegen je Datei unter src/app/(app)/hilfe/abschnitte/.

import { isValidElement, type ReactNode } from "react";

/** Gruppen in Anzeige-Reihenfolge. Eine Gruppe je Zeile (AGENTS.md, Projektregeln). */
export const HILFE_GRUPPEN = [
  { id: "erste-schritte", titel: "Erste Schritte" },
  { id: "bestand", titel: "Bestand und Kontakte" },
  { id: "dokumente", titel: "Dokumente und Abrechnungen" },
  { id: "finanzen", titel: "Finanzen, Aufgaben und Versorger" },
  { id: "mieter", titel: "Mieter" },
  { id: "einrichtung", titel: "Einrichtung und Schnittstellen" },
] as const;

export type HilfeGruppe = (typeof HILFE_GRUPPEN)[number]["id"];

/** Was Gliederung und Filter von einem Abschnitt brauchen. */
export interface Gliederbar {
  id: string;
  gruppe: string;
  titel: string;
  kurz: string;
}

/** Abschnitte nach Gruppen (Reihenfolge von HILFE_GRUPPEN, innerhalb wie in der Liste); leere Gruppen fehlen. */
export function gruppiere<T extends Gliederbar>(
  abschnitte: readonly T[],
): { id: HilfeGruppe; titel: string; abschnitte: T[] }[] {
  return HILFE_GRUPPEN.map((g) => ({ id: g.id, titel: g.titel, abschnitte: abschnitte.filter((a) => a.gruppe === g.id) })).filter(
    (g) => g.abschnitte.length > 0,
  );
}

/** Fehler der Liste: doppelte oder ungültige Ids, unbekannte Gruppen, fehlende Kurzbeschreibung. Leer = in Ordnung. */
export function pruefeGliederung(abschnitte: readonly Gliederbar[]): string[] {
  const fehler: string[] = [];
  const bekannt = new Set<string>(HILFE_GRUPPEN.map((g) => g.id));
  const gesehen = new Set<string>();
  for (const a of abschnitte) {
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(a.id)) fehler.push(`Id „${a.id}“ ist kein Anker (a-z, 0-9, Bindestrich)`);
    if (gesehen.has(a.id)) fehler.push(`Id „${a.id}“ ist doppelt`);
    gesehen.add(a.id);
    if (!bekannt.has(a.gruppe)) fehler.push(`Gruppe „${a.gruppe}“ von „${a.id}“ ist unbekannt`);
    if (!a.kurz.trim()) fehler.push(`„${a.id}“ hat keine Kurzbeschreibung`);
  }
  return fehler;
}

const BLOCK = new Set(["p", "div", "li", "ul", "ol", "dl", "dt", "dd", "br", "h3", "h4", "table", "tr", "td", "th", "section"]);

/**
 * Sichtbarer Text eines Inhalts (Server, vor der Übergabe an den Filter): Zeichenketten und Zahlen aus Elementen und
 * ihren Kindern, Blöcke (Absatz, Listenpunkt …) durch Leerzeichen getrennt. Eigene Komponenten werden nicht ausgeführt, nur ihre Kinder gelesen.
 */
export function textAusInhalt(knoten: ReactNode): string {
  const teile: string[] = [];
  const lauf = (k: ReactNode): void => {
    if (k === null || k === undefined || typeof k === "boolean") return;
    if (typeof k === "string" || typeof k === "number" || typeof k === "bigint") {
      teile.push(String(k));
      return;
    }
    if (Array.isArray(k)) {
      k.forEach(lauf);
      return;
    }
    if (isValidElement<{ children?: ReactNode }>(k)) {
      const block = typeof k.type === "string" && BLOCK.has(k.type);
      if (block) teile.push(" ");
      lauf(k.props.children);
      if (block) teile.push(" ");
    }
  };
  lauf(knoten);
  return teile.join("").replace(/\s+/g, " ").trim();
}

/** Vergleichsform: klein, ohne Akzente (ä → a), ß → ss. */
export function normalisiere(text: string): string {
  return text
    .toLocaleLowerCase("de-DE")
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

/**
 * Was der Ausdruck der Hilfe enthält: die Treffer der Suche, sonst die offenen Abschnitte, ist nichts offen alle. `text` steht darüber.
 * `treffer` wie aus `filtereAbschnitte` (null: keine Suche).
 */
export function druckUmfang(abschnitte: readonly Gliederbar[], treffer: readonly string[] | null, offen: ReadonlySet<string>, begriff: string): { ids: Set<string>; text: string } {
  const suche = begriff.trim();
  if (treffer?.length === 0) return { ids: new Set(), text: `Hilfe – kein Abschnitt enthält „${suche}“` };
  const gewaehlt = abschnitte.filter((a) => (treffer ? treffer.includes(a.id) : offen.has(a.id)));
  const gedruckt = gewaehlt.length > 0 ? gewaehlt : abschnitte;
  const ids = new Set(gedruckt.map((a) => a.id));
  if (gedruckt.length === abschnitte.length) return { ids, text: "Hilfe – alle Abschnitte" };
  return { ids, text: `Hilfe – ${gedruckt.length} von ${abschnitte.length} Abschnitten${treffer ? ` (Suche „${suche}“)` : ""}: ${gedruckt.map((a) => a.titel).join("; ")}` };
}

/**
 * Ids der Abschnitte, die zum Suchbegriff passen: Jedes Wort muss in Titel, Kurzbeschreibung oder Text vorkommen.
 * Leerer Begriff: null (kein Filter).
 */
export function filtereAbschnitte(abschnitte: readonly (Gliederbar & { text: string })[], begriff: string): string[] | null {
  const woerter = normalisiere(begriff).split(/\s+/).filter(Boolean);
  if (woerter.length === 0) return null;
  return abschnitte
    .filter((a) => {
      const heuhaufen = normalisiere(`${a.titel} ${a.kurz} ${a.text}`);
      return woerter.every((w) => heuhaufen.includes(w));
    })
    .map((a) => a.id);
}
