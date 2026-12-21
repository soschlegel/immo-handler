// Reine Regeln der eingeschränkten Sicht (Paket „zugang“, Entwurf Abschnitt 4). Keine Abhängigkeit zu Datenbank
// oder Next: `sicht.ts` lädt die Eingaben je Anfrage aus der Datenbank und setzt den Bereich hier zusammen.
//
// Ein eingeschränkter Nutzer sieht
// - „eigen“: Einheiten, an denen einer seiner Eigentümer einen wirksamen Anteil > 0 hat, und die Einträge am
//   Wohnobjekt, die ihm zuzurechnen sind (`orteDesEigentuemers`). Ein Wohnobjekt, in dem ihm nur Einheiten gehören,
//   ist für ihn eine lesbare Hülle (Stammdaten), Einträge am Objekt und fremde Einheiten bleiben unsichtbar.
// - „freigegeben“: Wohnobjekte aus den Freigaben samt allen Einheiten (lesen oder bearbeiten).
// Recht je Ort: lesen (alle), ändern (eigen und freigegeben-bearbeiten, nur mit Rolle EDITOR), Zusatzrechte
// (nur eigen, Rolle EDITOR, nur Web-Sitzung).

export type OrtRecht = "lesen" | "aendern" | "zusatz";
export const ORT_RECHTE: readonly OrtRecht[] = ["lesen", "aendern", "zusatz"];

export type FreigabeRecht = "LESEN" | "BEARBEITEN";

export interface BereichEingabe {
  /** wirksame Rolle ist mindestens EDITOR (bei Keys: Minimum aus Rolle und Scope) */
  darfSchreiben: boolean;
  /** Web-Sitzung (Zusatzrechte nie über Keys) */
  sitzung: boolean;
  eigentuemerIds: readonly string[];
  /** vereinigte Orte der verknüpften Eigentümer (`orteDesEigentuemers`) */
  eigen: { wohnobjektIds: Iterable<string>; objektEintraegeIds: Iterable<string>; wohnungIds: Iterable<string> };
  freigaben: readonly { wohnobjektId: string; recht: FreigabeRecht }[];
  /** Einheiten der freigegebenen Wohnobjekte */
  einheitenDerFreigaben: readonly { id: string; wohnobjektId: string }[];
}

export interface Bereich {
  eigentuemerIds: string[];
  /** Einheiten je Recht */
  wohnungen: Record<OrtRecht, Set<string>>;
  /** Einträge am Wohnobjekt (Buchungen, Dokumente, Kontakte … am Objekt) und Stammdaten ändern, je Recht */
  objekte: Record<OrtRecht, Set<string>>;
  /** Wohnobjekte, deren Stammdaten lesbar sind (auch als Hülle) */
  huellen: Set<string>;
  /** Freigaben je Wohnobjekt (für Anzeige und Zusammenfassung) */
  freigaben: Map<string, FreigabeRecht>;
}

const leer = (): Record<OrtRecht, Set<string>> => ({ lesen: new Set(), aendern: new Set(), zusatz: new Set() });

export function baueBereich(e: BereichEingabe): Bereich {
  const wohnungen = leer();
  const objekte = leer();
  const freigaben = new Map<string, FreigabeRecht>();
  for (const f of e.freigaben) freigaben.set(f.wohnobjektId, f.recht);

  for (const id of e.eigen.wohnungIds) {
    wohnungen.lesen.add(id);
    if (e.darfSchreiben) wohnungen.aendern.add(id);
    if (e.darfSchreiben && e.sitzung) wohnungen.zusatz.add(id);
  }
  for (const id of e.eigen.objektEintraegeIds) {
    objekte.lesen.add(id);
    if (e.darfSchreiben) objekte.aendern.add(id);
    if (e.darfSchreiben && e.sitzung) objekte.zusatz.add(id);
  }
  for (const [id, recht] of freigaben) {
    objekte.lesen.add(id);
    if (e.darfSchreiben && recht === "BEARBEITEN") objekte.aendern.add(id);
  }
  for (const w of e.einheitenDerFreigaben) {
    const recht = freigaben.get(w.wohnobjektId);
    if (!recht) continue;
    wohnungen.lesen.add(w.id);
    if (e.darfSchreiben && recht === "BEARBEITEN") wohnungen.aendern.add(w.id);
  }
  const huellen = new Set<string>([...e.eigen.wohnobjektIds, ...objekte.lesen]);
  return { eigentuemerIds: [...new Set(e.eigentuemerIds)], wohnungen, objekte, huellen, freigaben };
}

/** Darf der Bereich ein Wohnobjekt als Ganzes lesen (Hülle) bzw. seine Stammdaten ändern? */
export function wohnobjektErlaubt(b: Bereich, id: string, recht: OrtRecht): boolean {
  return recht === "lesen" ? b.huellen.has(id) : b.objekte[recht].has(id);
}

/** Ort eines Eintrags: Einträge am Wohnobjekt oder an einer Einheit. */
export type AufgeloesterOrt = { art: "wohnobjekt"; id: string } | { art: "wohnung"; id: string } | { art: "keiner" };

export function ortErlaubt(b: Bereich, ort: AufgeloesterOrt, recht: OrtRecht): boolean {
  if (ort.art === "wohnobjekt") return b.objekte[recht].has(ort.id);
  if (ort.art === "wohnung") return b.wohnungen[recht].has(ort.id);
  return false;
}
