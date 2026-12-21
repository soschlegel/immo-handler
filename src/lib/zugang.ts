// Zugang mit eingeschränkter Sicht (Paket „zugang“): Texte und Zusammenfassung für die Oberfläche. Reine Funktionen.

export type FreigabeRecht = "LESEN" | "BEARBEITEN";
export const FREIGABE_RECHTE: readonly FreigabeRecht[] = ["LESEN", "BEARBEITEN"];

export const FREIGABE_TEXT: Record<FreigabeRecht, string> = {
  LESEN: "nur lesen",
  BEARBEITEN: "lesen und bearbeiten",
};

/** Wie eine Person ein Wohnobjekt sieht. */
export type SichtArt = "eigen" | "einheiten" | "bearbeiten" | "lesen";

export const SICHT_TEXT: Record<SichtArt, string> = {
  eigen: "eigen",
  einheiten: "nur eigene Einheiten",
  bearbeiten: "freigegeben, bearbeiten",
  lesen: "freigegeben, nur lesen",
};

export interface SichtbaresObjekt {
  id: string;
  name: string;
  art: SichtArt;
  /** sichtbare Einheiten des Objekts */
  einheiten: number;
}

/** „sieht 3 Objekte: Lindenhof (eigen), Parkstraße (freigegeben, nur lesen) …“ bzw. „sieht nichts“. */
export function zusammenfassung(objekte: readonly SichtbaresObjekt[]): string {
  if (objekte.length === 0) return "sieht keine Objekte";
  const teile = objekte.map((o) => `${o.name} (${SICHT_TEXT[o.art]})`);
  return `sieht ${objekte.length === 1 ? "1 Objekt" : `${objekte.length} Objekte`}: ${teile.join(", ")}`;
}

/** Ordnet ein Wohnobjekt nach dem stärksten Recht ein: eigen vor bearbeiten vor lesen vor nur Einheiten. */
export function sichtArt(o: { eintraegeEigen: boolean; freigabe: FreigabeRecht | null; einheitenEigen: boolean }): SichtArt | null {
  if (o.eintraegeEigen) return "eigen";
  if (o.freigabe === "BEARBEITEN") return "bearbeiten";
  if (o.freigabe === "LESEN") return "lesen";
  if (o.einheitenEigen) return "einheiten";
  return null;
}
