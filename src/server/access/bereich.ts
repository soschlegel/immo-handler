// Reine Regeln der eingeschränkten Sicht (Paket „zugang“, Entwurf Abschnitt 4). Keine Abhängigkeit zu Datenbank
// oder Next: `sicht.ts` lädt die Eingaben je Anfrage aus der Datenbank und setzt den Bereich hier zusammen.
//
// Ein eingeschränkter Nutzer sieht
// - „eigen“: Einheiten, an denen einer seiner Eigentümer einen wirksamen Anteil > 0 hat, und die Einträge am
//   Wohnobjekt, die ihm zuzurechnen sind (`orteDesEigentuemers`). Ein Wohnobjekt, in dem ihm nur Einheiten gehören,
//   ist für ihn eine lesbare Hülle (Stammdaten), Einträge am Objekt und fremde Einheiten bleiben unsichtbar.
// - „freigegeben“: Wohnobjekte aus den Freigaben samt allen Einheiten (lesen oder bearbeiten).
// Gemischtes Eigentum (Paket „sicher“): Hat ein Wohnobjekt keine eigenen Anteile und gehören seine Einheiten
// verschiedenen Eigentümern, darf jeder von ihnen die Einträge am Objekt (und dessen Stammdaten) nur lesen; ändern
// nur, wer Anteile am Objekt oder eine Freigabe „bearbeiten“ hat (bzw. ADMIN).
// Recht je Ort: lesen (alle), ändern (eigen und freigegeben-bearbeiten, nur mit Rolle EDITOR), Zusatzrechte
// (nur eigen, Rolle EDITOR, nur Web-Sitzung), KI-Auswertung (nur eigen, Rolle EDITOR; Web und REST mit Schreib-Key,
// über MCP sperrt sie die Schnittstelle selbst).

export type OrtRecht = "lesen" | "aendern" | "zusatz" | "ki";
export const ORT_RECHTE: readonly OrtRecht[] = ["lesen", "aendern", "zusatz", "ki"];

export type FreigabeRecht = "LESEN" | "BEARBEITEN";

export interface BereichEingabe {
  /** wirksame Rolle ist mindestens EDITOR (bei Keys: Minimum aus Rolle und Scope) */
  darfSchreiben: boolean;
  /** Web-Sitzung (Zusatzrechte nie über Keys) */
  sitzung: boolean;
  eigentuemerIds: readonly string[];
  /**
   * vereinigte Orte der verknüpften Eigentümer (`orteDesEigentuemers`). `objektEintraegeNurLesen`: Einträge am Objekt
   * gemischten Eigentums, die er nur lesen darf (gilt nicht, wenn ein anderer seiner Eigentümer sie als „eigen“ hat).
   */
  eigen: { wohnobjektIds: Iterable<string>; objektEintraegeIds: Iterable<string>; objektEintraegeNurLesen?: Iterable<string>; wohnungIds: Iterable<string> };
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
  /** Rechte an E-Mails (und ihren Anhängen) der eigenen Gmail-Verbindung, solange sie keinem Ort zugeordnet sind */
  eigenePost: Record<OrtRecht, boolean>;
}

const leer = (): Record<OrtRecht, Set<string>> => ({ lesen: new Set(), aendern: new Set(), zusatz: new Set(), ki: new Set() });

export function baueBereich(e: BereichEingabe): Bereich {
  const wohnungen = leer();
  const objekte = leer();
  const freigaben = new Map<string, FreigabeRecht>();
  for (const f of e.freigaben) freigaben.set(f.wohnobjektId, f.recht);

  const nurLesen = new Set(e.eigen.objektEintraegeNurLesen ?? []);
  for (const id of nurLesen) objekte.lesen.add(id);
  for (const [ziel, eigen] of [
    [wohnungen, e.eigen.wohnungIds],
    [objekte, [...e.eigen.objektEintraegeIds].filter((id) => !nurLesen.has(id))],
  ] as const) {
    for (const id of eigen) {
      ziel.lesen.add(id);
      if (e.darfSchreiben) ziel.aendern.add(id);
      if (e.darfSchreiben) ziel.ki.add(id);
      if (e.darfSchreiben && e.sitzung) ziel.zusatz.add(id);
    }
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
  const eigenePost = { lesen: true, aendern: e.darfSchreiben, zusatz: e.darfSchreiben && e.sitzung, ki: e.darfSchreiben };
  return { eigentuemerIds: [...new Set(e.eigentuemerIds)], wohnungen, objekte, huellen, freigaben, eigenePost };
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
