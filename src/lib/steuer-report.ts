// Steuer-Report je Jahr: steuerrelevante Einnahmen und Ausgaben nach Kategorie, Grundsteuer, Überschuss –
// gesamt, je Wohnung und getrennt für Buchungen am Wohnobjekt; seit Paket „steuer“ dazu Abschreibung, Erhaltungs-
// rücklage, verteilte Erhaltungsaufwendungen, eine Gliederung in Anlehnung an die Anlage V und „Bitte prüfen“.
// Reine Funktionen; die Daten lädt der Dienst `src/server/dienste/steuer-report.ts`. Überschlag, keine
// Steuerberatung.
//
// Regeln:
// 1. Gezählt werden nur Buchungen mit `steuerrelevant` aus dem Jahr (Datum 1.1.–31.12.).
// 2. Buchungen am Wohnobjekt werden nicht auf Wohnungen verteilt, sondern als eigener Bereich
//    („nicht einer Wohnung zugeordnet“) ausgewiesen; sie zählen zur Gesamtsumme.
// 3. Grundsteuer nie doppelt: Die erfasste Grundsteuer einer Wohnung (Tabelle Grundsteuer) zählt als Ausgabe
//    nur, wenn es für diese Wohnung im selben Jahr keine Ausgabe-Buchung der Kategorie GRUNDSTEUER gibt –
//    gleich ob diese steuerrelevant ist. Gibt es eine, gilt die Buchung (mit ihrem Haken „steuerrelevant“) und
//    die erfasste Grundsteuer wird nur als Hinweis gezeigt. Grundsteuer-Buchungen am Wohnobjekt ändern daran
//    nichts, weil die erfasste Grundsteuer immer zu einer Wohnung gehört – außer am Objekt mit genau einer Einheit
//    (Regel 6).
// 4. Selbstnutzung (Paket „Häuser“): Der Report gilt der Vermietung. Ausgaben einer Einheit und ihre erfasste
//    Grundsteuer zählen nur zeitanteilig, taggenau für die Tage des Jahres ohne Selbstnutzung (vermietet oder
//    leer): Betrag × Tage ohne Selbstnutzung / Tage des Jahres, kaufmännisch gerundet. Einnahmen zählen voll.
//    Eine das ganze Jahr selbst genutzte Einheit erscheint nur, wenn sie Einnahmen hat.
// 5. Für Einheiten mit Selbstnutzung im Jahr listet ein eigener Teil die nach § 35a EStG gekennzeichneten Posten
//    der Hausgeldabrechnungen des Jahres und die gekennzeichneten Ausgabe-Buchungen des Jahres an der Einheit
//    (bzw. nach Regel 6 am Objekt mit genau dieser einen Einheit) – gleich ob „steuerrelevant“, denn der Haken gilt
//    der Vermietung. Haushaltsnahe Dienstleistungen, Handwerkerleistungen, Lohnanteil; die Beträge stehen voll da,
//    die Aufteilung bei gemischter Nutzung bleibt der Steuererklärung überlassen.
// 6. Buchungen am Wohnobjekt (Paket „steuer“): Hat das Objekt genau eine Einheit (selbstständiges Haus), gelten
//    sie als Buchungen dieser Einheit – Ausgaben zählen taggenau anteilig wie in Regel 4, eine Grundsteuer-Buchung
//    am Objekt verdrängt die erfasste Grundsteuer der Einheit (Regel 3). Sie bleiben im Bereich „am Objekt“ stehen,
//    mit dem Anteil der Einheit. Bei mehreren Einheiten werden sie nicht aufgeteilt; sie entfallen nur, wenn alle
//    Einheiten das ganze Jahr selbst genutzt sind, und tragen sonst einen Hinweis, wenn eine Einheit des Objekts im
//    Jahr selbst genutzt wurde.
// 7. Paket „steuer“ – Verteilung (§ 82b EStDV, `src/lib/steuer/verteilung.ts`): Eine Instandhaltung mit „verteilen auf
//    n Jahre“ zählt im Jahr der Zahlung nur mit Teil 1 (Buchung mit `verteilung`), Teile späterer Jahre stehen dort als
//    zusätzliche Zeilen. Selbstnutzung wie in Regel 4 auf den Teil des Jahres.
// 8. Paket „steuer“ – zusätzliche Zeilen (`src/lib/steuer/zusatz.ts`): AfA, Zuführung zur Erhaltungsrücklage (Abzug)
//    und aus der Rücklage bezahlte Erhaltung, Teile verteilter Instandhaltungen aus Vorjahren. Sie zählen in den
//    Ausgaben ihres Bereichs und gesamt, bei Selbstnutzung anteilig wie Regel 4 bzw. 6 (eine Stelle: `anteilig`). Eine
//    Einheit bzw. ein Objekt erscheint auch, wenn es nur zusätzliche Zeilen hat.
// 9. Paket „steuer“ – Gliederung (`src/lib/steuer/gliederung.ts`) je Bereich und gesamt, „Bitte prüfen“
//    (`src/lib/steuer/pruefen.ts`) für den ganzen Report.
// 10. Paket „steuer2“ – `ansatz`: je steuerrelevanter Buchung des Jahres der Weg vom vollen Betrag über den Teil einer
//    Verteilung (Regel 7) zum gezählten Betrag (Regeln 4 und 6), auch für Buchungen, die ganz entfallen. Daraus rechnet
//    die Überleitung von der Jahresmappe zum Report (`src/lib/steuer/ueberleitung.ts`).

import { jahrVon } from "./belege/jahr";
import { BUCHUNGS_KATEGORIEN, type BuchungsArt, type BuchungsKategorie } from "./finanzen";
import { euroText } from "./geld";
import { anteiligCent, jahresAnteil, type JahresAnteil } from "./nutzung";
import { gliedere, type Gliederung } from "./steuer/gliederung";
import { pruefPunkte, type Mietvergleich, type PruefPunkt } from "./steuer/pruefen";
import type { HausgeldAngabe } from "./steuer/ruecklage";
import { rubrikVon, type Rubrik } from "./steuer/rubriken";
import { verteilungImJahr, type VerteilungsTeil } from "./steuer/verteilung";
import { verteilungText, zusatzZeilen, type Anteilig, type Ort, type ReportAbschreibung, type VerteilteBuchung, type ZusatzZeile } from "./steuer/zusatz";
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
  /** Regel 5 (Paket „steuer“): § 35a, unabhängig von `steuerrelevant`; fehlt = keines */
  steuerermaessigung?: Steuerermaessigung | null;
  lohnanteilCent?: number | null;
  /** Regel 7 (Paket „steuer“): verteilt auf 2–5 Jahre, Rest angesetzt im Jahr; fehlt = nicht verteilt */
  verteilungJahre?: number | null;
  restAnsetzenJahr?: number | null;
  /** für die Aktion „Rest in diesem Jahr ansetzen“ */
  version?: number;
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
  /** „Bitte prüfen“ (Paket „steuer“): Mietverhältnis im Jahr; Kaltmiete gegen Vergleichsmiete */
  vermietetImJahr?: boolean;
  mietvergleich?: Mietvergleich | null;
  /** Paket „hinweise“: bewusst ohne Abschreibung; Version der Einheit für die Aktion im Report */
  ohneAbschreibung?: boolean;
  version?: number;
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

/** Nach § 35a gekennzeichnete Ausgabe-Buchung einer selbst genutzten Einheit (Regel 5). */
export interface ReportSteuerBuchung {
  id: string;
  datum: Date;
  beschreibung: string | null;
  kategorie: BuchungsKategorie;
  betragCent: number;
  steuerermaessigung: Steuerermaessigung;
  lohnanteilCent: number | null;
  /** am Wohnobjekt gebucht (Regel 6) */
  amObjekt: boolean;
  beleg: { id: string; titel: string } | null;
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
  /** Regel 8: zusätzliche Zeilen (in `ausgabenCent` enthalten) */
  zusatz: ZusatzZeile[];
  /** Regel 9 */
  gliederung: Gliederung;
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
  /** Regel 6: Wohnobjekt mit genau einer Einheit – Ausgaben folgen ihrem Anteil (`selbstnutzung` ist ihr Anteil) */
  einheitTitel?: string;
  /** Report je Eigentümer: sein Anteil an diesem Bereich in Hundertstel-Prozent */
  anteilBasispunkte?: number;
}

export interface ReportZeile extends ReportBuchung {
  bereichTitel: string;
  /** Betrag laut Buchung; `betragCent` ist der gezählte (bei Selbstnutzung anteilige) Betrag. */
  betragVollCent: number;
  /** Report je Eigentümer: sein Anteil am Ort der Buchung in Hundertstel-Prozent */
  anteilBasispunkte?: number;
  /** Regel 9 */
  rubrik: Rubrik;
  /** Regel 7: Teil der Verteilung in diesem Jahr */
  verteilung?: VerteilungsTeil;
  soGerechnet?: string | null;
}

/** Regel 5: eine im Jahr selbst genutzte Einheit mit ihren gekennzeichneten Posten. */
export interface SelbstnutzungsBereich {
  id: string;
  titel: string;
  anteil: JahresAnteil;
  posten: ReportSteuerPosten[];
  /** gekennzeichnete Ausgabe-Buchungen des Jahres, nach Datum */
  buchungen: ReportSteuerBuchung[];
  /** Summen je Kennzeichen über Posten und Buchungen: Betrag und Lohnanteil */
  summen: { steuerermaessigung: Steuerermaessigung; betragCent: number; lohnanteilCent: number }[];
}

/** Regel 10: eine steuerrelevante Buchung auf dem Weg vom vollen zum gezählten Betrag (Cent, ohne Vorzeichen). */
export interface AnsatzZeile {
  id: string;
  wohnungId: string | null;
  wohnobjektId: string | null;
  art: BuchungsArt;
  kategorie: BuchungsKategorie;
  /** laut Buchung */
  vollCent: number;
  /** nach der Verteilung (ohne Verteilung gleich `vollCent`) */
  teilCent: number;
  /** nach der Kürzung bei Selbstnutzung */
  gezaehltCent: number;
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
  /** Regel 9: „Bitte prüfen“ */
  pruefen: PruefPunkt[];
  /** Regel 10 */
  ansatz: AnsatzZeile[];
  /** gesetzt, wenn der Report für einen Eigentümer gerechnet ist (src/lib/steuer-report-eigentum.ts) */
  eigentuemer?: { id: string; name: string };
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
  /** Regel 8: Abschreibungsreihen (alle; die Funktion rechnet je Jahr) */
  abschreibungen?: ReportAbschreibung[];
  /** Regel 8: Hausgeld-Abrechnung bzw. Wirtschaftsplan des Jahres je Einheit */
  hausgeld?: HausgeldAngabe[];
  /** Regeln 7 und 9: Instandhaltungen (Ausgaben, auch nicht steuerrelevante) der vier Vorjahre */
  fruehereInstandhaltung?: ReportBuchung[];
}

/** Jahr einer Buchung nur über `src/lib/belege/jahr.ts` (Sicht „steuerlich“: Jahr der Zahlung). */
function imJahr(d: Date, jahr: number): boolean {
  return jahrVon(d) === jahr;
}

function kategorieSummen(buchungen: ReportBuchung[], art: BuchungsArt): KategorieSumme[] {
  const summen = new Map<BuchungsKategorie, number>();
  for (const b of buchungen) if (b.art === art) summen.set(b.kategorie, (summen.get(b.kategorie) ?? 0) + b.betragCent);
  return BUCHUNGS_KATEGORIEN.filter((k) => summen.has(k)).map((k) => ({ kategorie: k, cent: summen.get(k) as number }));
}

/**
 * Summen aus gezählten Buchungen, gezählter Grundsteuer und zusätzlichen Zeilen (Regel 8; alle auf der Seite der
 * Werbungskosten) – auch für den Report je Eigentümer.
 */
export function summen(buchungen: ReportBuchung[], grundsteuerCent: number, zusatz: ZusatzZeile[] = []): Summen {
  const einnahmen = kategorieSummen(buchungen, "EINNAHME");
  const ausgaben = kategorieSummen(buchungen, "AUSGABE");
  const einnahmenCent = einnahmen.reduce((s, k) => s + k.cent, 0);
  const ausgabenCent = ausgaben.reduce((s, k) => s + k.cent, 0) + grundsteuerCent + zusatz.reduce((s, z) => s + z.cent, 0);
  return {
    einnahmen,
    ausgaben,
    grundsteuerCent,
    einnahmenCent,
    ausgabenCent,
    ueberschussCent: einnahmenCent - ausgabenCent,
    zusatz,
    gliederung: gliedere(buchungen, grundsteuerCent, zusatz),
  };
}

/** Regel 7: Grundlage einer Buchung im Jahr (bei Verteilung der Teil des Jahres). */
function verteilungVon(b: ReportBuchung, jahr: number): VerteilungsTeil | undefined {
  if (!b.verteilungJahre) return undefined;
  const t = verteilungImJahr(
    { betragCent: b.betragCent, zahlJahr: jahrVon(b.datum), jahre: b.verteilungJahre, restAnsetzenJahr: b.restAnsetzenJahr ?? null },
    jahr,
  );
  return t ?? undefined;
}

function alsVerteilt(b: ReportBuchung): VerteilteBuchung {
  return {
    id: b.id,
    version: b.version ?? 1,
    betragCent: b.betragCent,
    datum: b.datum,
    verteilungJahre: b.verteilungJahre as number,
    restAnsetzenJahr: b.restAnsetzenJahr ?? null,
    beschreibung: b.beschreibung,
    beleg: b.beleg,
    wohnungId: b.wohnungId,
    wohnobjektId: b.wohnobjektId,
  };
}

/**
 * Regel 3: true, wenn die erfasste Grundsteuer einer Wohnung zählt, also keine Ausgabe-Buchung der Kategorie
 * GRUNDSTEUER für diese Wohnung im Jahr vorliegt.
 */
export function grundsteuerZaehlt(wohnungId: string, jahr: number, buchungen: ReportBuchung[], einzigesObjektId?: string): boolean {
  return !buchungen.some(
    (b) =>
      (b.wohnungId === wohnungId || (einzigesObjektId !== undefined && !b.wohnungId && b.wohnobjektId === einzigesObjektId)) &&
      b.kategorie === "GRUNDSTEUER" &&
      b.art === "AUSGABE" &&
      imJahr(b.datum, jahr),
  );
}

/** Regel 5: Summen je Kennzeichen in fester Reihenfolge. */
function steuerSummen(posten: Pick<ReportSteuerPosten, "steuerermaessigung" | "betragCent" | "lohnanteilCent">[]): SelbstnutzungsBereich["summen"] {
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
  /** Regel 6: Wohnobjekt → seine einzige Einheit */
  const einzigeEinheit = new Map<string, ReportWohnung>();
  for (const o of e.objekte) {
    const einheiten = e.wohnungen.filter((w) => w.wohnobjektId === o.id);
    if (einheiten.length === 1) {
      einzigeEinheit.set(o.id, einheiten[0]);
      continue;
    }
    const anteile = einheiten.map((w) => anteilJe.get(w.id) as JahresAnteil);
    if (anteile.some((a) => a.selbstTage > 0)) objektMitSelbst.add(o.id);
    if (anteile.length > 0 && anteile.every((a) => a.tage === 0)) objektGanzSelbst.add(o.id);
  }
  /** Einheit, deren Anteil für die Buchung gilt: ihre eigene bzw. die einzige des Objekts (Regel 6). */
  const einheitVon = (b: Pick<ReportBuchung, "wohnungId" | "wohnobjektId">): string | null =>
    b.wohnungId ?? (b.wohnobjektId ? (einzigeEinheit.get(b.wohnobjektId)?.id ?? null) : null);
  /** Regeln 4 und 6 an einer Stelle: gezählter Teil eines Ausgabe-Betrags am Ort. */
  const anteilig: Anteilig = (voll: number, ort: Ort) => {
    const einheit = einheitVon(ort);
    if (einheit) {
      const a = anteilJe.get(einheit);
      if (!a || a.selbstTage === 0) return { cent: voll, text: null };
      const cent = anteiligCent(voll, a);
      return { cent, text: `anteilig ${a.tage}/${a.jahrestage} Tage ohne Selbstnutzung = ${euroText(cent)}` };
    }
    return ort.wohnobjektId && objektGanzSelbst.has(ort.wohnobjektId) ? { cent: 0, text: "alle Einheiten selbst genutzt" } : { cent: voll, text: null };
  };
  const ansatz: AnsatzZeile[] = [];
  const gezaehlt = relevant
    .map((b) => {
      const verteilung = b.art === "AUSGABE" ? verteilungVon(b, e.jahr) : undefined;
      const basis = verteilung ? verteilung.cent : b.betragCent;
      const a = b.art === "AUSGABE" ? anteilig(basis, b) : { cent: basis, text: null };
      ansatz.push({ id: b.id, wohnungId: b.wohnungId, wohnobjektId: b.wohnobjektId, art: b.art, kategorie: b.kategorie, vollCent: b.betragCent, teilCent: basis, gezaehltCent: a.cent });
      const teile = [verteilung && verteilungText(b.betragCent, verteilung, e.jahr), a.text].filter(Boolean);
      return {
        ...b,
        betragVollCent: b.betragCent,
        betragCent: a.cent,
        rubrik: rubrikVon(b.kategorie, b.art),
        ...(verteilung ? { verteilung } : {}),
        soGerechnet: teile.length > 0 ? teile.join("; ") : null,
      };
    })
    .filter((b) => b.betragCent !== 0 || b.betragVollCent === 0);

  // Regel 8: zusätzliche Zeilen (Hausgeld je Einheit voll, steuerrelevant, Ausgaben minus Erstattungen)
  const hausgeldVoll = new Map<string, number>();
  const hausgeldZahlungen = new Map<string, number>();
  for (const b of relevant) {
    const einheit = b.kategorie === "HAUSGELD" ? einheitVon(b) : null;
    if (einheit) hausgeldVoll.set(einheit, (hausgeldVoll.get(einheit) ?? 0) + (b.art === "AUSGABE" ? b.betragCent : -b.betragCent));
    if (einheit && b.art === "AUSGABE") hausgeldZahlungen.set(einheit, (hausgeldZahlungen.get(einheit) ?? 0) + 1);
  }
  const frueher = (e.fruehereInstandhaltung ?? []).filter((b) => b.art === "AUSGABE" && b.kategorie === "INSTANDHALTUNG");
  const zusatz = zusatzZeilen({
    jahr: e.jahr,
    abschreibungen: e.abschreibungen ?? [],
    hausgeld: e.hausgeld ?? [],
    hausgeldVoll,
    hausgeldZahlungen,
    fruehereVerteilt: frueher.filter((b) => b.steuerrelevant && b.verteilungJahre).map(alsVerteilt),
    anteilig,
  });
  const zusatzJeWohnung = new Map<string, ZusatzZeile[]>();
  const zusatzJeObjekt = new Map<string, ZusatzZeile[]>();
  for (const z of zusatz.zeilen) {
    const m = z.wohnungId ? zusatzJeWohnung : zusatzJeObjekt;
    const k = (z.wohnungId ?? z.wohnobjektId) as string;
    m.set(k, [...(m.get(k) ?? []), z]);
  }

  // Buchungen einmal nach Ort gruppieren (Reihenfolge bleibt), statt je Einheit bzw. Objekt alle zu durchsuchen.
  type Gezaehlt = (typeof gezaehlt)[number];
  const jeWohnung = new Map<string, Gezaehlt[]>();
  const jeObjekt = new Map<string, Gezaehlt[]>();
  const zu = (m: Map<string, Gezaehlt[]>, k: string, b: Gezaehlt) => {
    const l = m.get(k);
    if (l) l.push(b);
    else m.set(k, [b]);
  };
  for (const b of gezaehlt) {
    if (b.wohnungId) zu(jeWohnung, b.wohnungId, b);
    if (b.wohnobjektId) zu(jeObjekt, b.wohnobjektId, b);
  }

  const wohnungen: Bereich[] = [];
  /** Regel 9/7 von „Bitte prüfen“ (Paket „konto2“): erfasste Grundsteuer neben Grundsteuer-Buchungen */
  const grundsteuerPruefen: { wohnungId: string; erfasstCent: number; anteiligCent: number; gebuchtCent: number }[] = [];
  for (const w of e.wohnungen) {
    const eigene = jeWohnung.get(w.id) ?? [];
    const anteil = anteilJe.get(w.id) as JahresAnteil;
    const gs = anteil.tage > 0 ? grundsteuerJe.get(w.id) : undefined;
    const eigeneZusatz = zusatzJeWohnung.get(w.id) ?? [];
    if (eigene.length === 0 && gs === undefined && eigeneZusatz.length === 0) continue;
    const einzigesObjekt = w.wohnobjektId && einzigeEinheit.get(w.wohnobjektId)?.id === w.id ? w.wohnobjektId : undefined;
    const zaehlt = gs !== undefined && grundsteuerZaehlt(w.id, e.jahr, imJahrAlle, einzigesObjekt);
    const gsAnteilig = gs === undefined ? 0 : anteiligCent(gs, anteil);
    if (gs !== undefined && !zaehlt) {
      const gebucht = imJahrAlle
        .filter((b) => b.kategorie === "GRUNDSTEUER" && (b.wohnungId === w.id || (einzigesObjekt !== undefined && !b.wohnungId && b.wohnobjektId === einzigesObjekt)))
        .reduce((s, b) => s + (b.art === "AUSGABE" ? b.betragCent : -b.betragCent), 0);
      grundsteuerPruefen.push({ wohnungId: w.id, erfasstCent: gs, anteiligCent: gsAnteilig, gebuchtCent: gebucht });
    }
    wohnungen.push({
      art: "wohnung",
      id: w.id,
      titel: `${w.wohnobjektName} · ${w.bezeichnung}`,
      grundsteuer: gs === undefined ? null : { betragCent: gs, gezaehlt: zaehlt, anteiligCent: gsAnteilig },
      selbstnutzung: anteil.selbstTage > 0 ? anteil : null,
      ...summen(eigene, zaehlt ? gsAnteilig : 0, eigeneZusatz),
    });
  }

  const objekte: Bereich[] = [];
  for (const o of e.objekte) {
    const eigene = jeObjekt.get(o.id) ?? [];
    const eigeneZusatz = zusatzJeObjekt.get(o.id) ?? [];
    if (eigene.length === 0 && eigeneZusatz.length === 0) continue;
    const einzige = einzigeEinheit.get(o.id);
    const anteil = einzige ? (anteilJe.get(einzige.id) as JahresAnteil) : null;
    objekte.push({
      art: "wohnobjekt",
      id: o.id,
      titel: `${o.name} (am Objekt)`,
      grundsteuer: null,
      selbstnutzung: anteil && anteil.selbstTage > 0 ? anteil : null,
      ...(objektMitSelbst.has(o.id) ? { mitSelbstnutzung: true } : {}),
      ...(einzige ? { einheitTitel: einzige.bezeichnung } : {}),
      ...summen(eigene, 0, eigeneZusatz),
    });
  }

  const titel = new Map<string, string>();
  for (const b of [...wohnungen, ...objekte]) titel.set(b.id, b.titel);
  // Nur Buchungen, deren Ort in den Stammdaten vorkommt (alle, solange die Daten aus einer Abfrage stammen).
  const gezaehlteBuchungen = gezaehlt.filter((b) => titel.has((b.wohnungId ?? b.wohnobjektId) as string));
  const grundsteuerGesamt = wohnungen.reduce((s, w) => s + (w.grundsteuer?.gezaehlt ? w.grundsteuer.anteiligCent : 0), 0);
  const zusatzGesamt = [...wohnungen, ...objekte].flatMap((b) => b.zusatz);

  const selbstgenutzt: SelbstnutzungsBereich[] = [];
  for (const w of e.wohnungen) {
    const anteil = anteilJe.get(w.id) as JahresAnteil;
    if (anteil.selbstTage === 0) continue;
    const posten = (e.steuerPosten ?? []).filter((p) => p.wohnungId === w.id);
    const buchungen: ReportSteuerBuchung[] = imJahrAlle
      .filter((b) => b.art === "AUSGABE" && b.steuerermaessigung && einheitVon(b) === w.id)
      .sort((a, b) => a.datum.getTime() - b.datum.getTime() || a.id.localeCompare(b.id))
      .map((b) => ({
        id: b.id,
        datum: b.datum,
        beschreibung: b.beschreibung,
        kategorie: b.kategorie,
        betragCent: b.betragCent,
        steuerermaessigung: b.steuerermaessigung as Steuerermaessigung,
        lohnanteilCent: b.lohnanteilCent ?? null,
        amObjekt: !b.wohnungId,
        beleg: b.beleg,
      }));
    selbstgenutzt.push({
      id: w.id,
      titel: `${w.wohnobjektName} · ${w.bezeichnung}`,
      anteil,
      posten,
      buchungen,
      summen: steuerSummen([...posten, ...buchungen]),
    });
  }

  // Regel 9: „Bitte prüfen“
  const verteiltAlle = [...relevant.filter((b) => b.art === "AUSGABE" && b.kategorie === "INSTANDHALTUNG" && b.verteilungJahre), ...frueher.filter((b) => b.steuerrelevant && b.verteilungJahre)];
  const pruefen = pruefPunkte({
    jahr: e.jahr,
    wohnungen: e.wohnungen.map((w) => ({
      id: w.id,
      titel: `${w.wohnobjektName} · ${w.bezeichnung}`,
      wohnobjektId: w.wohnobjektId ?? "",
      vermietetImJahr: w.vermietetImJahr ?? false,
      selbstnutzungen: w.selbstnutzungen ?? [],
      mietvergleich: w.mietvergleich ?? null,
      ohneAbschreibung: w.ohneAbschreibung ?? false,
      version: w.version,
    })),
    objekte: e.objekte.map((o) => ({ id: o.id, name: `${o.name} (am Objekt)` })),
    abschreibungen: e.abschreibungen ?? [],
    ruecklage: zusatz.ruecklage,
    hausgeld: e.hausgeld ?? [],
    instandhaltung: [...imJahrAlle, ...frueher].filter((b) => b.art === "AUSGABE" && b.kategorie === "INSTANDHALTUNG" && jahrVon(b.datum) >= e.jahr - 3),
    verteilt: verteiltAlle.map(alsVerteilt),
    tilgung: gezaehlteBuchungen.filter((b) => b.kategorie === "TILGUNG").map((b) => ({ titel: titel.get((b.wohnungId ?? b.wohnobjektId) as string) as string, ort: b })),
    grundsteuer: grundsteuerPruefen,
  });

  return {
    jahr: e.jahr,
    wohnungen,
    objekte,
    gesamt: summen(gezaehlteBuchungen, grundsteuerGesamt, zusatzGesamt),
    buchungen: gezaehlteBuchungen
      .map((b) => ({ ...b, bereichTitel: titel.get((b.wohnungId ?? b.wohnobjektId) as string) as string }))
      .sort((a, b) => a.datum.getTime() - b.datum.getTime() || a.id.localeCompare(b.id)),
    selbstgenutzt,
    pruefen,
    ansatz,
  };
}
