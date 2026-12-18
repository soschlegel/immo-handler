// Rollen der Kontakte und wo sie erlaubt sind (Paket „Kontakte“). Reine Funktionen, auch im Browser nutzbar.

/** Alle Rollen in fester Anzeige-Reihenfolge (wie der Enum `KontaktRolle` im Schema). */
export const KONTAKT_ROLLEN = [
  "WEG_VERWALTUNG",
  "MIETVERWALTUNG",
  "HAUSMEISTER",
  "VERWALTUNGSBEIRAT",
  "HANDWERKER",
  "VERSORGER",
  "BUERGE",
  "BETREUER",
  "ANGEHOERIGE",
  "ANSPRECHPARTNER",
  "SONSTIGE",
] as const;
export type KontaktRolle = (typeof KONTAKT_ROLLEN)[number];

/** Orte, an denen Kontakte hängen können. */
export const KONTAKT_ORTE = ["wohnobjekt", "mietverhaeltnis"] as const;
export type KontaktOrt = (typeof KONTAKT_ORTE)[number];

export const KONTAKT_ROLLE_BEZEICHNUNG: Record<KontaktRolle, string> = {
  WEG_VERWALTUNG: "WEG-Verwaltung",
  MIETVERWALTUNG: "Mietverwaltung",
  HAUSMEISTER: "Hausmeister",
  VERWALTUNGSBEIRAT: "Verwaltungsbeirat (Vertretung der Eigentümergemeinschaft)",
  HANDWERKER: "Handwerker",
  VERSORGER: "Versorger",
  BUERGE: "Bürge",
  BETREUER: "Betreuer",
  ANGEHOERIGE: "Angehörige",
  ANSPRECHPARTNER: "Ansprechpartner",
  SONSTIGE: "Sonstige",
};

const ERLAUBT: Record<KontaktOrt, readonly KontaktRolle[]> = {
  wohnobjekt: ["WEG_VERWALTUNG", "MIETVERWALTUNG", "HAUSMEISTER", "VERWALTUNGSBEIRAT", "HANDWERKER", "VERSORGER", "SONSTIGE"],
  mietverhaeltnis: ["BUERGE", "BETREUER", "ANGEHOERIGE", "ANSPRECHPARTNER", "SONSTIGE"],
};

export function istKontaktRolle(wert: unknown): wert is KontaktRolle {
  return typeof wert === "string" && (KONTAKT_ROLLEN as readonly string[]).includes(wert);
}

/** Am Ort erlaubte Rollen in Anzeige-Reihenfolge. */
export function rollenFuerOrt(ort: KontaktOrt): readonly KontaktRolle[] {
  return ERLAUBT[ort];
}

/** true, wenn `rolle` am Ort `ort` erlaubt ist. */
export function rolleErlaubt(rolle: string, ort: KontaktOrt): boolean {
  return istKontaktRolle(rolle) && ERLAUBT[ort].includes(rolle);
}

/** Angezeigter Name: Name, sonst Firma. */
export function kontaktAnzeigeName(k: { name: string; firma: string | null }): string {
  return k.name || k.firma || "";
}

/** Sortiert (Kopie) nach Rolle in fester Reihenfolge, dann nach angezeigtem Namen (deutsch, ohne Groß/klein). */
export function sortiereKontakte<T extends { rolle: string; name: string; firma: string | null }>(liste: readonly T[]): T[] {
  const rang = (r: string) => {
    const i = (KONTAKT_ROLLEN as readonly string[]).indexOf(r);
    return i < 0 ? KONTAKT_ROLLEN.length : i;
  };
  return [...liste].sort(
    (a, b) =>
      rang(a.rolle) - rang(b.rolle) ||
      kontaktAnzeigeName(a).localeCompare(kontaktAnzeigeName(b), "de", { sensitivity: "base" }),
  );
}

/** Gruppen je Rolle (in Reihenfolge), nur Rollen mit Kontakten. */
export function gruppiereKontakte<T extends { rolle: string; name: string; firma: string | null }>(
  liste: readonly T[],
): { rolle: KontaktRolle; kontakte: T[] }[] {
  const gruppen: { rolle: KontaktRolle; kontakte: T[] }[] = [];
  for (const k of sortiereKontakte(liste)) {
    if (!istKontaktRolle(k.rolle)) continue;
    const letzte = gruppen.at(-1);
    if (letzte?.rolle === k.rolle) letzte.kontakte.push(k);
    else gruppen.push({ rolle: k.rolle, kontakte: [k] });
  }
  return gruppen;
}
