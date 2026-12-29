// Auswahl einer Auswertung (Paket „auswertungen“): Thema, Zeitraum in ganzen Jahren, Ort, Eigentümer. Reine Funktionen für Seite
// (Suchparameter), PDF-Route (Pfadteile, damit die Dateiansicht sie kennt) und Schnittstellen.
//
// Regeln:
// 1. Der Zeitraum umfasst höchstens MAX_JAHRE ganze Jahre und endet spätestens im laufenden Jahr.
// 2. Die Seite nimmt Unpassendes nie still hin: Ein zu langer Zeitraum wird gekürzt und mit Hinweis gezeigt.
// 3. Ohne Angabe: das laufende Jahr und bis zu vier davor, soweit es dort Daten gibt.

export const THEMEN = ["ueberschuss", "ausgaben", "steuer", "darlehen"] as const;
export type Thema = (typeof THEMEN)[number];

export const THEMA_TITEL: Record<Thema, string> = {
  ueberschuss: "Überschuss und Rendite",
  ausgaben: "Ausgaben nach Kategorie",
  steuer: "Steuer im Überblick",
  darlehen: "Darlehen und Vermögen",
};

/** Kurze Namen für die Reiter */
export const THEMA_KURZ: Record<Thema, string> = { ueberschuss: "Überschuss", ausgaben: "Ausgaben", steuer: "Steuer", darlehen: "Darlehen & Vermögen" };

export const MAX_JAHRE = 10;
const STANDARD_JAHRE = 5;

export interface AuswertungsOrt {
  /** `wohnobjekt` = Objekt mit allen Einheiten */
  art: "wohnobjekt" | "wohnung";
  id: string;
}

export interface AuswertungsWahl {
  thema: Thema;
  von: number;
  bis: number;
  ort: AuswertungsOrt | null;
  eigentuemerId: string | null;
}

export const istThema = (w: unknown): w is Thema => typeof w === "string" && (THEMEN as readonly string[]).includes(w);
const ID = /^[A-Za-z0-9_-]{1,50}$/;
const jahrAus = (w: string | undefined): number | null => (w && /^\d{4}$/.test(w) && Number(w) >= 1900 && Number(w) <= 2200 ? Number(w) : null);

export function jahreListe(w: Pick<AuswertungsWahl, "von" | "bis">): number[] {
  return Array.from({ length: Math.max(0, w.bis - w.von + 1) }, (_, i) => w.von + i);
}

/** „2024“ oder „2022–2026“ */
export const zeitraumText = (w: Pick<AuswertungsWahl, "von" | "bis">) => (w.von === w.bis ? String(w.von) : `${w.von}–${w.bis}`);

/** „wohnung:id“ → Ort; Unbrauchbares → null */
export function ortAus(text: string | undefined): AuswertungsOrt | null {
  const [art, id, ...rest] = (text ?? "").split(":");
  return (art === "wohnobjekt" || art === "wohnung") && id && ID.test(id) && rest.length === 0 ? { art, id } : null;
}

/** Suchparameter der Seite; `datenAb` ist das erste Jahr mit Buchungen. */
export function leseWahl(suche: Record<string, string | undefined>, datenAb: number, laufendesJahr: number): { wahl: AuswertungsWahl; hinweise: string[] } {
  const hinweise: string[] = [];
  const erstes = Math.min(laufendesJahr, datenAb);
  const bisRoh = jahrAus(suche.bis);
  const vonRoh = jahrAus(suche.von);
  let bis = Math.min(bisRoh ?? laufendesJahr, laufendesJahr);
  let von = Math.min(vonRoh ?? Math.max(erstes, bis - STANDARD_JAHRE + 1), laufendesJahr);
  if (vonRoh !== null && bisRoh === null) bis = Math.min(laufendesJahr, von + MAX_JAHRE - 1);
  if (von > bis) [von, bis] = [bis, von];
  if (bis - von + 1 > MAX_JAHRE) {
    von = bis - MAX_JAHRE + 1;
    hinweise.push(`Eine Auswertung umfasst höchstens ${MAX_JAHRE} Jahre; gezeigt werden ${von} bis ${bis}.`);
  }
  if ((suche.von && vonRoh === null) || (suche.bis && bisRoh === null)) hinweise.push("Das Jahr in der Adresse ist ungültig; gezeigt wird der Standard-Zeitraum.");
  const ort = ortAus(suche.ort);
  if (suche.ort && !ort) hinweise.push("Der Ort in der Adresse ist ungültig; gezeigt werden alle Objekte.");
  const eig = suche.eigentuemer;
  return { wahl: { thema: istThema(suche.reiter) ? suche.reiter : "ueberschuss", von, bis, ort, eigentuemerId: eig && ID.test(eig) ? eig : null }, hinweise };
}

/** Adresse der Seite zu einer Wahl */
export function auswertungHref(w: AuswertungsWahl): string {
  const p = new URLSearchParams({ reiter: w.thema, von: String(w.von), bis: String(w.bis) });
  if (w.ort) p.set("ort", `${w.ort.art}:${w.ort.id}`);
  if (w.eigentuemerId) p.set("eigentuemer", w.eigentuemerId);
  return `/auswertungen?${p.toString()}`;
}

const ALLE = "alle";

/** Pfadteile der PDF-Route: Thema, Zeitraum, Ort, Eigentümer (nur Zeichen, die die Dateiansicht zulässt) */
export function wahlZuPfad(w: AuswertungsWahl): [string, string, string, string] {
  return [w.thema, `${w.von}-${w.bis}`, w.ort ? `${w.ort.art}-${w.ort.id}` : ALLE, w.eigentuemerId ?? ALLE];
}

export const pdfHref = (w: AuswertungsWahl) => `/api/auswertungen/${wahlZuPfad(w).join("/")}`;

/** Gegenstück zu `wahlZuPfad`; Ungültiges → null (die Route antwortet dann mit 404). */
export function wahlAusPfad(teile: readonly string[], laufendesJahr: number): AuswertungsWahl | null {
  const [thema, zeitraum = "", ortText = "", eigentuemer = ""] = teile;
  const z = /^(\d{4})-(\d{4})$/.exec(zeitraum);
  const von = jahrAus(z?.[1]);
  const bis = jahrAus(z?.[2]);
  if (teile.length !== 4 || !istThema(thema) || von === null || bis === null) return null;
  if (von > bis || bis > laufendesJahr || bis - von + 1 > MAX_JAHRE) return null;
  const ort = ortText === ALLE ? null : ortAus(ortText.replace("-", ":"));
  if (ortText !== ALLE && !ort) return null;
  if (!ID.test(eigentuemer)) return null;
  return { thema, von, bis, ort, eigentuemerId: eigentuemer === ALLE ? null : eigentuemer };
}
