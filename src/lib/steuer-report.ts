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
// 4. Selbstnutzung (Paket „Häuser“): Der Report gilt der Vermietung. Ausgaben einer Einheit und ihre erfasste
//    Grundsteuer zählen nur zeitanteilig, taggenau für die Tage des Jahres ohne Selbstnutzung (vermietet oder
//    leer): Betrag × Tage ohne Selbstnutzung / Tage des Jahres, kaufmännisch gerundet. Einnahmen zählen voll.
//    Eine das ganze Jahr selbst genutzte Einheit erscheint nur, wenn sie Einnahmen hat. Buchungen am Wohnobjekt
//    werden nicht aufgeteilt; sie entfallen nur, wenn alle Einheiten des Objekts das ganze Jahr selbst genutzt
//    sind, und tragen sonst einen Hinweis, wenn eine Einheit des Objekts im Jahr selbst genutzt wurde.
// 5. Für Einheiten mit Selbstnutzung im Jahr listet ein eigener Teil die nach § 35a EStG gekennzeichneten Posten
//    der Hausgeldabrechnungen des Jahres (haushaltsnahe Dienstleistungen, Handwerkerleistungen, Lohnanteil). Die
//    Beträge stehen voll da; die Aufteilung bei gemischter Nutzung bleibt der Steuererklärung überlassen.

import { BUCHUNGS_KATEGORIEN, type BuchungsArt, type BuchungsKategorie } from "./finanzen";
import { anteiligCent, jahresAnteil, type JahresAnteil } from "./nutzung";
import type { Zeitraum } from "./zeitraum";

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
  /** für Regel 4 (fehlt = keine Selbstnutzung) */
  wohnobjektId?: string;
  selbstnutzungen?: Zeitraum[];
}

export const STEUERERMAESSIGUNGEN = ["HAUSHALTSNAHE_DIENSTLEISTUNG", "HANDWERKERLEISTUNG"] as const;
export type Steuerermaessigung = (typeof STEUERERMAESSIGUNGEN)[number];

export const STEUERERMAESSIGUNG_TEXT: Record<Steuerermaessigung, string> = {
  HAUSHALTSNAHE_DIENSTLEISTUNG: "Haushaltsnahe Dienstleistung",
  HANDWERKERLEISTUNG: "Handwerkerleistung",
};

/** Gekennzeichneter Posten einer Hausgeldabrechnung (Regel 5). */
export interface ReportSteuerPosten {
  id: string;
  wohnungId: string;
  abrechnungId: string;
  bezeichnung: string;
  betragCent: number;
  steuerermaessigung: Steuerermaessigung;
  lohnanteilCent: number | null;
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
  /**
   * Erfasste Grundsteuer der Wohnung im Jahr; `gezaehlt` falsch, wenn schon als Buchung erfasst. `betragCent` ist
   * der Jahresbetrag, `anteiligCent` der gezählte Teil (Regel 4).
   */
  grundsteuer: { betragCent: number; gezaehlt: boolean; anteiligCent: number } | null;
  /** Regel 4: Tage mit Selbstnutzung im Jahr (nur Einheiten, die im Jahr selbst genutzt wurden) */
  selbstnutzung: JahresAnteil | null;
  /** Regel 4: Wohnobjekt, von dem eine Einheit im Jahr selbst genutzt wurde (Buchungen nicht aufgeteilt) */
  mitSelbstnutzung?: boolean;
}

export interface ReportZeile extends ReportBuchung {
  bereichTitel: string;
  /** Betrag laut Buchung; `betragCent` ist der gezählte (bei Selbstnutzung anteilige) Betrag. */
  betragVollCent: number;
}

/** Regel 5: eine im Jahr selbst genutzte Einheit mit ihren gekennzeichneten Posten. */
export interface SelbstnutzungsBereich {
  id: string;
  titel: string;
  anteil: JahresAnteil;
  posten: ReportSteuerPosten[];
  /** Summen je Kennzeichen: Betrag und Lohnanteil */
  summen: { steuerermaessigung: Steuerermaessigung; betragCent: number; lohnanteilCent: number }[];
}

export interface SteuerReport {
  jahr: number;
  wohnungen: Bereich[];
  /** Buchungen am Wohnobjekt („nicht einer Wohnung zugeordnet“) */
  objekte: Bereich[];
  gesamt: Summen;
  /** steuerrelevante Buchungen des Jahres, nach Datum */
  buchungen: ReportZeile[];
  /** Regel 5 */
  selbstgenutzt: SelbstnutzungsBereich[];
}

export interface ReportEingabe {
  jahr: number;
  /** Buchungen mit Datum im Jahr (auch nicht steuerrelevante; die Funktion filtert selbst). */
  buchungen: ReportBuchung[];
  grundsteuern: ReportGrundsteuer[];
  /** Stammdaten in Anzeige-Reihenfolge */
  wohnungen: ReportWohnung[];
  objekte: ReportObjekt[];
  /** Regel 5: gekennzeichnete Posten der Hausgeldabrechnungen des Jahres */
  steuerPosten?: ReportSteuerPosten[];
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

/** Regel 5: Summen je Kennzeichen in fester Reihenfolge. */
function steuerSummen(posten: ReportSteuerPosten[]): SelbstnutzungsBereich["summen"] {
  return STEUERERMAESSIGUNGEN.filter((k) => posten.some((p) => p.steuerermaessigung === k)).map((k) => {
    const eigene = posten.filter((p) => p.steuerermaessigung === k);
    return {
      steuerermaessigung: k,
      betragCent: eigene.reduce((s, p) => s + p.betragCent, 0),
      lohnanteilCent: eigene.reduce((s, p) => s + (p.lohnanteilCent ?? 0), 0),
    };
  });
}

export function berechneSteuerReport(e: ReportEingabe): SteuerReport {
  const imJahrAlle = e.buchungen.filter((b) => imJahr(b.datum, e.jahr));
  const relevant = imJahrAlle.filter((b) => b.steuerrelevant);
  const grundsteuerJe = new Map<string, number>();
  for (const g of e.grundsteuern) grundsteuerJe.set(g.wohnungId, (grundsteuerJe.get(g.wohnungId) ?? 0) + g.betragCent);

  // Regel 4: Anteil je Einheit; Objekte, deren Einheiten alle das ganze Jahr selbst genutzt sind, bzw. mit Selbstnutzung.
  const anteilJe = new Map<string, JahresAnteil>();
  for (const w of e.wohnungen) anteilJe.set(w.id, jahresAnteil(w.selbstnutzungen ?? [], e.jahr));
  const objektGanzSelbst = new Set<string>();
  const objektMitSelbst = new Set<string>();
  for (const o of e.objekte) {
    const einheiten = e.wohnungen.filter((w) => w.wohnobjektId === o.id);
    const anteile = einheiten.map((w) => anteilJe.get(w.id) as JahresAnteil);
    if (anteile.some((a) => a.selbstTage > 0)) objektMitSelbst.add(o.id);
    if (anteile.length > 0 && anteile.every((a) => a.tage === 0)) objektGanzSelbst.add(o.id);
  }
  const gezaehltCent = (b: ReportBuchung): number => {
    if (b.wohnungId) {
      const a = anteilJe.get(b.wohnungId);
      return b.art === "AUSGABE" && a ? anteiligCent(b.betragCent, a) : b.betragCent;
    }
    return b.wohnobjektId && objektGanzSelbst.has(b.wohnobjektId) ? 0 : b.betragCent;
  };
  const gezaehlt = relevant
    .map((b) => ({ ...b, betragVollCent: b.betragCent, betragCent: gezaehltCent(b) }))
    .filter((b) => b.betragCent !== 0 || b.betragVollCent === 0);

  const wohnungen: Bereich[] = [];
  for (const w of e.wohnungen) {
    const eigene = gezaehlt.filter((b) => b.wohnungId === w.id);
    const anteil = anteilJe.get(w.id) as JahresAnteil;
    const gs = anteil.tage > 0 ? grundsteuerJe.get(w.id) : undefined;
    if (eigene.length === 0 && gs === undefined) continue;
    const zaehlt = gs !== undefined && grundsteuerZaehlt(w.id, e.jahr, imJahrAlle);
    const gsAnteilig = gs === undefined ? 0 : anteiligCent(gs, anteil);
    wohnungen.push({
      art: "wohnung",
      id: w.id,
      titel: `${w.wohnobjektName} · ${w.bezeichnung}`,
      grundsteuer: gs === undefined ? null : { betragCent: gs, gezaehlt: zaehlt, anteiligCent: gsAnteilig },
      selbstnutzung: anteil.selbstTage > 0 ? anteil : null,
      ...summen(eigene, zaehlt ? gsAnteilig : 0),
    });
  }

  const objekte: Bereich[] = [];
  for (const o of e.objekte) {
    const eigene = gezaehlt.filter((b) => b.wohnobjektId === o.id);
    if (eigene.length === 0) continue;
    objekte.push({
      art: "wohnobjekt",
      id: o.id,
      titel: `${o.name} (am Objekt)`,
      grundsteuer: null,
      selbstnutzung: null,
      ...(objektMitSelbst.has(o.id) ? { mitSelbstnutzung: true } : {}),
      ...summen(eigene, 0),
    });
  }

  const titel = new Map<string, string>();
  for (const b of [...wohnungen, ...objekte]) titel.set(b.id, b.titel);
  // Nur Buchungen, deren Ort in den Stammdaten vorkommt (alle, solange die Daten aus einer Abfrage stammen).
  const gezaehlteBuchungen = gezaehlt.filter((b) => titel.has((b.wohnungId ?? b.wohnobjektId) as string));
  const grundsteuerGesamt = wohnungen.reduce((s, w) => s + (w.grundsteuer?.gezaehlt ? w.grundsteuer.anteiligCent : 0), 0);

  const selbstgenutzt: SelbstnutzungsBereich[] = [];
  for (const w of e.wohnungen) {
    const anteil = anteilJe.get(w.id) as JahresAnteil;
    if (anteil.selbstTage === 0) continue;
    const posten = (e.steuerPosten ?? []).filter((p) => p.wohnungId === w.id);
    selbstgenutzt.push({ id: w.id, titel: `${w.wohnobjektName} · ${w.bezeichnung}`, anteil, posten, summen: steuerSummen(posten) });
  }

  return {
    jahr: e.jahr,
    wohnungen,
    objekte,
    gesamt: summen(gezaehlteBuchungen, grundsteuerGesamt),
    buchungen: gezaehlteBuchungen
      .map((b) => ({ ...b, bereichTitel: titel.get((b.wohnungId ?? b.wohnobjektId) as string) as string }))
      .sort((a, b) => a.datum.getTime() - b.datum.getTime() || a.id.localeCompare(b.id)),
    selbstgenutzt,
  };
}
