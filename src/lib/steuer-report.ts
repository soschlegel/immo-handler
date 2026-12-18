// Steuer-Report je Jahr: steuerrelevante Einnahmen und Ausgaben nach Kategorie, Grundsteuer, Überschuss –
// gesamt, je Wohnung und getrennt für Buchungen am Wohnobjekt. Reine Funktionen; die Daten lädt der Dienst
// `src/server/dienste/steuer-report.ts`. Keine Steuerberechnung (AfA, Anlage V), nur Summen.
//
// Regeln:
// 1. Gezählt werden nur Buchungen mit `steuerrelevant` aus dem Jahr (Datum 1.1.–31.12.).
// 2. Buchungen am Wohnobjekt werden nicht auf Wohnungen verteilt, sondern als eigener Bereich
//    („nicht einer Wohnung zugeordnet“) ausgewiesen; sie zählen zur Gesamtsumme.
// 3. Grundsteuer nie doppelt: Die erfasste Grundsteuer einer Wohnung (Tabelle Grundsteuer) zählt als Ausgabe
//    nur, wenn es für diese Wohnung im selben Jahr keine Ausgabe-Buchung der Kategorie GRUNDSTEUER gibt –
//    gleich ob diese steuerrelevant ist. Gibt es eine, gilt die Buchung (mit ihrem Haken „steuerrelevant“) und
//    die erfasste Grundsteuer wird nur als Hinweis gezeigt. Grundsteuer-Buchungen am Wohnobjekt ändern daran
//    nichts, weil die erfasste Grundsteuer immer zu einer Wohnung gehört.

import { BUCHUNGS_KATEGORIEN, type BuchungsArt, type BuchungsKategorie } from "./finanzen";

export interface ReportBuchung {
  id: string;
  art: BuchungsArt;
  kategorie: BuchungsKategorie;
  betragCent: number;
  datum: Date;
  beschreibung: string | null;
  steuerrelevant: boolean;
  wohnungId: string | null;
  wohnobjektId: string | null;
  beleg: { id: string; titel: string } | null;
}

export interface ReportGrundsteuer {
  wohnungId: string;
  betragCent: number;
}

export interface ReportWohnung {
  id: string;
  bezeichnung: string;
  wohnobjektName: string;
}

export interface ReportObjekt {
  id: string;
  name: string;
}

export interface KategorieSumme {
  kategorie: BuchungsKategorie;
  cent: number;
}

export interface Summen {
  einnahmen: KategorieSumme[];
  ausgaben: KategorieSumme[];
  /** gezählte Grundsteuer aus der Tabelle Grundsteuer (nicht aus Buchungen) */
  grundsteuerCent: number;
  einnahmenCent: number;
  /** Ausgaben aus Buchungen plus gezählte Grundsteuer */
  ausgabenCent: number;
  ueberschussCent: number;
}

export interface Bereich extends Summen {
  art: "wohnung" | "wohnobjekt";
  id: string;
  titel: string;
  /** Erfasste Grundsteuer der Wohnung im Jahr; `gezaehlt` falsch, wenn schon als Buchung erfasst. */
  grundsteuer: { betragCent: number; gezaehlt: boolean } | null;
}

export interface ReportZeile extends ReportBuchung {
  bereichTitel: string;
}

export interface SteuerReport {
  jahr: number;
  wohnungen: Bereich[];
  /** Buchungen am Wohnobjekt („nicht einer Wohnung zugeordnet“) */
  objekte: Bereich[];
  gesamt: Summen;
  /** steuerrelevante Buchungen des Jahres, nach Datum */
  buchungen: ReportZeile[];
}

export interface ReportEingabe {
  jahr: number;
  /** Buchungen mit Datum im Jahr (auch nicht steuerrelevante; die Funktion filtert selbst). */
  buchungen: ReportBuchung[];
  grundsteuern: ReportGrundsteuer[];
  /** Stammdaten in Anzeige-Reihenfolge */
  wohnungen: ReportWohnung[];
  objekte: ReportObjekt[];
}

function imJahr(d: Date, jahr: number): boolean {
  return d.getUTCFullYear() === jahr;
}

function kategorieSummen(buchungen: ReportBuchung[], art: BuchungsArt): KategorieSumme[] {
  const summen = new Map<BuchungsKategorie, number>();
  for (const b of buchungen) if (b.art === art) summen.set(b.kategorie, (summen.get(b.kategorie) ?? 0) + b.betragCent);
  return BUCHUNGS_KATEGORIEN.filter((k) => summen.has(k)).map((k) => ({ kategorie: k, cent: summen.get(k) as number }));
}

function summen(buchungen: ReportBuchung[], grundsteuerCent: number): Summen {
  const einnahmen = kategorieSummen(buchungen, "EINNAHME");
  const ausgaben = kategorieSummen(buchungen, "AUSGABE");
  const einnahmenCent = einnahmen.reduce((s, k) => s + k.cent, 0);
  const ausgabenCent = ausgaben.reduce((s, k) => s + k.cent, 0) + grundsteuerCent;
  return { einnahmen, ausgaben, grundsteuerCent, einnahmenCent, ausgabenCent, ueberschussCent: einnahmenCent - ausgabenCent };
}

/**
 * Regel 3: true, wenn die erfasste Grundsteuer einer Wohnung zählt, also keine Ausgabe-Buchung der Kategorie
 * GRUNDSTEUER für diese Wohnung im Jahr vorliegt.
 */
export function grundsteuerZaehlt(wohnungId: string, jahr: number, buchungen: ReportBuchung[]): boolean {
  return !buchungen.some(
    (b) => b.wohnungId === wohnungId && b.kategorie === "GRUNDSTEUER" && b.art === "AUSGABE" && imJahr(b.datum, jahr),
  );
}

export function berechneSteuerReport(e: ReportEingabe): SteuerReport {
  const imJahrAlle = e.buchungen.filter((b) => imJahr(b.datum, e.jahr));
  const relevant = imJahrAlle.filter((b) => b.steuerrelevant);
  const grundsteuerJe = new Map<string, number>();
  for (const g of e.grundsteuern) grundsteuerJe.set(g.wohnungId, (grundsteuerJe.get(g.wohnungId) ?? 0) + g.betragCent);

  const wohnungen: Bereich[] = [];
  for (const w of e.wohnungen) {
    const eigene = relevant.filter((b) => b.wohnungId === w.id);
    const gs = grundsteuerJe.get(w.id);
    if (eigene.length === 0 && gs === undefined) continue;
    const gezaehlt = gs !== undefined && grundsteuerZaehlt(w.id, e.jahr, imJahrAlle);
    wohnungen.push({
      art: "wohnung",
      id: w.id,
      titel: `${w.wohnobjektName} · ${w.bezeichnung}`,
      grundsteuer: gs === undefined ? null : { betragCent: gs, gezaehlt },
      ...summen(eigene, gezaehlt ? (gs as number) : 0),
    });
  }

  const objekte: Bereich[] = [];
  for (const o of e.objekte) {
    const eigene = relevant.filter((b) => b.wohnobjektId === o.id);
    if (eigene.length === 0) continue;
    objekte.push({ art: "wohnobjekt", id: o.id, titel: `${o.name} (am Objekt)`, grundsteuer: null, ...summen(eigene, 0) });
  }

  const titel = new Map<string, string>();
  for (const b of [...wohnungen, ...objekte]) titel.set(b.id, b.titel);
  // Nur Buchungen, deren Ort in den Stammdaten vorkommt (alle, solange die Daten aus einer Abfrage stammen).
  const gezaehlteBuchungen = relevant.filter((b) => titel.has((b.wohnungId ?? b.wohnobjektId) as string));
  const grundsteuerGesamt = wohnungen.reduce((s, w) => s + (w.grundsteuer?.gezaehlt ? w.grundsteuer.betragCent : 0), 0);

  return {
    jahr: e.jahr,
    wohnungen,
    objekte,
    gesamt: summen(gezaehlteBuchungen, grundsteuerGesamt),
    buchungen: gezaehlteBuchungen
      .map((b) => ({ ...b, bereichTitel: titel.get((b.wohnungId ?? b.wohnobjektId) as string) as string }))
      .sort((a, b) => a.datum.getTime() - b.datum.getTime() || a.id.localeCompare(b.id)),
  };
}
