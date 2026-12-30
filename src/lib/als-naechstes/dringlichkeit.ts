// Dringlichkeit für „Als Nächstes“ auf der Startseite (Paket „startseite“): eine Reihenfolge über alle Quellen. Reine Funktionen.
//
// Die Punkte kommen aus denselben Anlässen wie „Was steht an“ (src/server/erinnerungen/anlaesse/) und aus dem, wofür es keinen Hinweis gibt
// (`ZUSATZ_QUELLEN`). Jede Quelle gehört zu einer Klasse; Klasse und Termin ergeben die Stufe, die kleinere steht oben:
//
//   1 notfall      offener Notfall (Schaden)
//   2 rechtsfrist  Frist mit Rechtsfolge: abgelaufen oder in höchstens 7 Tagen (Nebenkostenabrechnung, Zustimmung zur Mieterhöhung,
//                  Verjährung nach der Rückgabe, Löschpflichten, Wohnungsgeberbestätigung)
//   3 geld         Geld ist überfällig: Mietrückstand, abgelaufene Mahnfrist, fehlende Kaution
//   4 ueberfaellig Aufgabe, deren Termin vor heute liegt
//   5 antwort      jemand wartet: Schadensmeldung, neue Angaben eines Mieters oder Interessenten, gesperrter Link, abgelehnte
//                  Dateien von Mietern
//   6 bald         Termin heute oder in den nächsten 30 Tagen; dazu zählt der Kündigungstermin eines Vertrags unter „Versorger & Wartung“
//                  (Paket „weiterlaufen“, Entscheidung des Eigentümers: ein gewöhnlicher Termin, keine Frist mit Rechtsfolge)
//   7 spaeter      Termin weiter weg oder offen ohne Termin
//   8 sammel       Sammelpunkt ohne Termin: Kontoumsätze
//
// „E-Mails ohne Ort“ sind kein Punkt von „Als Nächstes“ (Paket „feinschliff“, Entscheidung des Eigentümers): Sie eilen nie, und die Liste soll leer
// sein können. Sie stehen unter „Was steht an“ › „Außerdem offen“ (dort hinter den Kontoumsätzen) und in der Karte der neuesten E-Mails.
//
// Gleichartiges (dieselbe Quelle in derselben Stufe) fassen „Als Nächstes“ und „Was steht an“ mit derselben Regel zusammen: `gleichartige`, ab
// `BUENDEL_AB`. „Als Nächstes“ bündelt nur, wenn nicht alles Platz hat; „Was steht an“ immer (`buendle`), die Zeile klappt dort auf.
//
// Je Stufe zuerst Aufgaben mit Priorität „Dringend“, dann der früheste Termin, dann ohne Termin. „Einrichten“ ist kein Punkt dieser Liste: Es hat nie
// einen Termin; seine Karte steht oben, wenn die Liste leer ist, sonst am Ende der Seite.
// Beispiel (heute 29.12.): Abrechnungsfrist 31.12. → Stufe 2, vor der seit Oktober überfälligen Aufgabe (4) und dem Rückstand (3).

import type { Anlass } from "@/lib/erinnerungen/anlaesse";
import { tageBis } from "@/lib/erinnerungen/regeln";
import { plusTage } from "@/lib/datum";

/** Punkte ohne eigenen Hinweis unter „Was steht an“: Aufgaben der nächsten Tage und Sammelpunkte („emails“ nur dort, nicht in „Als Nächstes“). */
export const ZUSATZ_QUELLEN = ["aufgabe-bald", "kontoumsaetze", "emails"] as const;
export type ZusatzQuelle = (typeof ZUSATZ_QUELLEN)[number];
export type Quelle = Exclude<Anlass, "woche" | "ausgeglichen"> | ZusatzQuelle;

type Klasse = "notfall" | "rechtsfrist" | "geld" | "aufgabe" | "antwort" | "termin" | "offen" | "sammel";

const KLASSE: Record<Quelle, Klasse> = {
  // Eine Quelle je Zeile.
  "schaden-notfallmeldung": "notfall",
  "schaden-notfall": "notfall",
  nebenkosten: "rechtsfrist",
  "mieterhoehung-frist": "rechtsfrist",
  "kaution-abrechnen": "rechtsfrist",
  "interessent-loeschen": "rechtsfrist",
  "dokument-loeschen": "rechtsfrist",
  rueckstand: "geld",
  mahnfrist: "geld",
  "kaution-offen": "geld",
  aufgabe: "aufgabe",
  "aufgabe-bald": "aufgabe",
  "schaden-meldung": "antwort",
  "schaden-ergaenzung": "antwort",
  "interessent-angaben": "antwort",
  "interessent-link-gesperrt": "antwort",
  "mieter-eingang-voll": "antwort",
  "interessent-link-ablauf": "termin",
  vertrag: "termin",
  befristung: "termin",
  staffel: "termin",
  "index-uebernehmen": "termin",
  zinsbindung: "termin",
  energieausweis: "offen",
  "schaden-stillstand": "offen",
  "unterschrift-fehlt": "offen",
  "unterschrift-verknuepfen": "offen",
  kontoumsaetze: "sammel",
  emails: "sammel",
};

export const STUFEN = ["notfall", "rechtsfrist", "geld", "ueberfaellig", "antwort", "bald", "spaeter", "sammel"] as const;
export type Stufe = (typeof STUFEN)[number];

/** So viele Punkte zeigt „Als Nächstes“ höchstens. */
export const HOECHSTENS = 5;
const RECHTSFRIST_TAGE = 7;
const BALD_TAGE = 30;
/** Ab so vielen gleichartigen Punkten einer Stufe entsteht eine gemeinsame Zeile. */
const BUENDEL_AB = 3;

export interface Punkt {
  /** eindeutig, z. B. „rueckstand:<Mietverhältnis>:<Beginn>“ */
  schluessel: string;
  quelle: Quelle;
  bezugId: string | null;
  /** maßgeblicher Termin (bei der Kaution die Verjährung); null: ohne Termin */
  termin: Date | null;
  /** Aufgabe mit Priorität „Dringend“ */
  dringend?: boolean;
  /** Aufgabe zu einer gesetzlichen Frist (Wohnungsgeberbestätigung) */
  rechtsfrist?: boolean;
}

export function stufeVon(p: Punkt, heute: Date): Stufe {
  const klasse = KLASSE[p.quelle];
  const tage = p.termin ? tageBis(p.termin, heute) : null;
  if (klasse === "notfall" || klasse === "geld" || klasse === "antwort" || klasse === "sammel") return klasse;
  if ((klasse === "rechtsfrist" || p.rechtsfrist) && tage !== null && tage <= RECHTSFRIST_TAGE) return "rechtsfrist";
  if (klasse === "aufgabe" && tage !== null && tage < 0) return "ueberfaellig";
  if (klasse !== "offen" && tage !== null && tage <= BALD_TAGE) return "bald";
  return "spaeter";
}

const zeit = (p: Punkt) => p.termin?.getTime() ?? Number.POSITIVE_INFINITY;
const sammelRang = (p: Punkt) => (p.quelle === "emails" ? 1 : 0);

/** Alle Punkte in der gemeinsamen Reihenfolge. */
export function ordne<T extends Punkt>(punkte: readonly T[], heute: Date): T[] {
  const rang = new Map(punkte.map((p) => [p, STUFEN.indexOf(stufeVon(p, heute))]));
  return [...punkte].sort(
    (a, b) =>
      rang.get(a)! - rang.get(b)! ||
      Number(b.dringend ?? false) - Number(a.dringend ?? false) ||
      (zeit(a) === zeit(b) ? 0 : zeit(a) - zeit(b)) ||
      sammelRang(a) - sammelRang(b) ||
      a.schluessel.localeCompare(b.schluessel),
  );
}

export type NaechstesZeile<T extends Punkt> = { art: "einzeln"; punkt: T } | { art: "buendel"; quelle: Quelle; punkte: T[]; /** davor stehen schon gleichartige einzeln: „2 weitere …“ */ weitere: boolean };

/** Gleichartig sind Punkte derselben Quelle in derselben Stufe; beide Notfall-Quellen sagen dasselbe. */
const artVon = (p: Punkt, heute: Date) => `${stufeVon(p, heute)}:${p.quelle === "schaden-notfallmeldung" ? "schaden-notfall" : p.quelle}`;

/** Gleichartige Punkte zusammen, in der Reihenfolge ihres ersten Punkts; `buendel`: genug für eine gemeinsame Zeile. */
export function gleichartige<T extends Punkt>(liste: readonly T[], heute: Date): { punkte: T[]; buendel: boolean }[] {
  const gruppen = new Map<string, T[]>();
  for (const p of liste) {
    const art = artVon(p, heute);
    const schon = gruppen.get(art);
    if (schon) schon.push(p);
    else gruppen.set(art, [p]);
  }
  return [...gruppen.values()].map((punkte) => ({ punkte, buendel: punkte.length >= BUENDEL_AB }));
}

/**
 * Ganze Liste in ihrer Reihenfolge, Gleichartiges ab drei in einer Zeile an der Stelle des ersten („Was steht an“).
 * Beispiel: 15 Abrechnungsfristen zum 31.12. und 2 Rückstände → „15 Nebenkostenabrechnungen mit Frist 31.12.2026“ und zwei einzelne Zeilen.
 */
export function buendle<T extends Punkt>(liste: readonly T[], heute: Date): NaechstesZeile<T>[] {
  const erste = new Map<T, T[] | null>();
  for (const g of gleichartige(liste, heute)) {
    if (g.buendel) erste.set(g.punkte[0], g.punkte);
    else for (const p of g.punkte) erste.set(p, null);
  }
  return liste.flatMap((p): NaechstesZeile<T>[] => {
    const punkte = erste.get(p);
    if (punkte === undefined) return [];
    return [punkte ? { art: "buendel", quelle: p.quelle, punkte, weitere: false } : { art: "einzeln", punkt: p }];
  });
}

/**
 * Die obersten Zeilen. Passt alles, steht jeder Punkt einzeln. Sonst werden ab drei gleichartige zu einer Zeile, damit eine Art nicht alle Plätze
 * füllt; bleiben dadurch Plätze frei, kommen aus dem dringendsten Bündel wieder einzelne nach vorn (der Rest: „4 weitere …“).
 * Beispiel: 6 überfällige Aufgaben und 1 Rückstand → Rückstand, 3 Aufgaben, „3 weitere Aufgaben“.
 */
export function alsNaechstes<T extends Punkt>(punkte: readonly T[], heute: Date, hoechstens = HOECHSTENS): { zeilen: NaechstesZeile<T>[]; gesamt: number } {
  const liste = ordne(punkte, heute);
  const gesamt = liste.length;
  if (gesamt <= hoechstens) return { zeilen: liste.map((punkt) => ({ art: "einzeln", punkt })), gesamt };

  const gruppen = gleichartige(liste, heute);
  const gruppeVon = new Map(gruppen.flatMap((g) => g.punkte.map((p) => [p, g.punkte] as const)));
  const gebuendelt = gruppen.filter((g) => g.buendel).map((g) => g.punkte);
  let frei = hoechstens - (gesamt - gebuendelt.reduce((summe, g) => summe + g.length - 1, 0));
  /** je Bündel: so viele Punkte stehen einzeln davor */
  const einzeln = new Map<T[], number>();
  for (const g of gebuendelt) {
    // Bliebe nur einer übrig, steht er statt des Bündels da; das kostet keinen Platz.
    const davor = Math.min(Math.max(frei, 0), g.length - 1);
    frei -= davor;
    einzeln.set(g, davor === g.length - 1 ? g.length : davor);
  }

  const zeilen: NaechstesZeile<T>[] = [];
  for (const p of liste) {
    const g = gruppeVon.get(p)!;
    const davor = einzeln.get(g);
    const stelle = g.indexOf(p);
    if (davor === undefined || stelle < davor) zeilen.push({ art: "einzeln", punkt: p });
    else if (stelle === davor) zeilen.push({ art: "buendel", quelle: p.quelle, punkte: g.slice(davor), weitere: davor > 0 });
  }
  return { zeilen: zeilen.slice(0, hoechstens), gesamt };
}

/** Bis dahin gelten Aufgaben als „bald fällig“ und stehen ohne eigenen Hinweis in der Liste (wie `istBaldFaellig`). */
export const aufgabenBis = (heute: Date) => plusTage(heute, 7);
