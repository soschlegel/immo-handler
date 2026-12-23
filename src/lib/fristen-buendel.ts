// Offene Nebenkostenabrechnungen auf Übersicht und Abrechnungen bündeln (Paket „navigation“, Entscheidung des
// Eigentümers): statt einer Zeile je Mietverhältnis eine Zeile je Wohnobjekt mit Anzahl, aufklappbar. Und an einer
// Stelle entschieden: Der Knopf heißt „Erstellen“, solange es keine Abrechnung gibt, „Weiter“, wenn ein Entwurf besteht.

export type Ampel = "gruen" | "gelb" | "rot";

export interface FristEintrag {
  mietverhaeltnisId: string;
  frist: Date;
  tageBis: number;
  ampel: Ampel;
  abrechnungId: string | null;
  wohnung: { wohnobjekt: string; wohnobjektId: string };
}

export interface FristBuendel<T extends FristEintrag> {
  wohnobjektId: string;
  wohnobjekt: string;
  /** nach Frist, die früheste zuerst */
  eintraege: T[];
  /** davon mit Entwurf */
  entwuerfe: number;
  /** früheste Frist (bestimmt Ampel und Anzeige der Zeile) */
  naechste: T;
}

const RANG: Record<Ampel, number> = { rot: 0, gelb: 1, gruen: 2 };

/** Eine Gruppe je Wohnobjekt; Gruppen nach der dringendsten Frist (abgelaufene zuerst), dann nach Namen. */
export function buendleFristen<T extends FristEintrag>(fristen: readonly T[]): FristBuendel<T>[] {
  const gruppen = new Map<string, T[]>();
  for (const f of fristen) {
    const liste = gruppen.get(f.wohnung.wohnobjektId) ?? [];
    liste.push(f);
    gruppen.set(f.wohnung.wohnobjektId, liste);
  }
  return [...gruppen.entries()]
    .map(([wohnobjektId, liste]) => {
      const eintraege = [...liste].sort((a, b) => a.tageBis - b.tageBis || RANG[a.ampel] - RANG[b.ampel]);
      return { wohnobjektId, wohnobjekt: eintraege[0].wohnung.wohnobjekt, eintraege, entwuerfe: eintraege.filter((e) => e.abrechnungId).length, naechste: eintraege[0] };
    })
    .sort((a, b) => a.naechste.tageBis - b.naechste.tageBis || a.wohnobjekt.localeCompare(b.wohnobjekt, "de"));
}

export type NebenkostenKnopf = { art: "erstellen"; text: "Erstellen" } | { art: "weiter"; text: "Weiter"; href: string };

/** Knopf zur Nebenkostenabrechnung eines Mietverhältnisses und Jahres: „Weiter“ zum Entwurf, sonst „Erstellen“. */
export function nebenkostenKnopf(entwurfId: string | null): NebenkostenKnopf {
  return entwurfId ? { art: "weiter", text: "Weiter", href: `/abrechnungen/${entwurfId}/nebenkosten` } : { art: "erstellen", text: "Erstellen" };
}
