// Schon gebucht? (Paket „konto2“, Entscheidung des Eigentümers vom 23.12.2026). Reine Funktion, Geld in Cent, Datum um
// 00:00 UTC. Sofort gebucht wird nur noch, wenn es am selben Ort für denselben Zeitraum keine Buchung derselben Art gibt
// und kein Jahresbetrag erfasst ist; sonst kommt der Umsatz mit „verknüpfen“ in die Prüfliste.
//
// Eingabe: Buchungen am selben fachlichen Ort (Einheit bzw. Objekt; bei Miete und Nebenkosten dasselbe
// Mietverhältnis bzw. die Einheit ohne Mietverhältnis; beim Darlehen der Ort des Darlehens; außer bei der Miete zählen
// Buchungen am Wohnobjekt ohne Einheit für jede Einheit des Objekts mit), derselben Richtung, im
// Kalenderjahr des Umsatzes, der Kategorien des Vorschlags. Die Teile
// nennen je Kategorie den Betrag des Umsatzes (Darlehen: Zins und Tilgung; sonst ein Teil mit dem ganzen Betrag).
//
// Paket „abgleich“ – Restbetrag: Eine Buchung zählt, solange ihr Rest (Betrag − Anteile verknüpfter Umsätze,
// `anteile.ts`) über 0 liegt; verglichen wird für „gleicher Betrag“ der Rest, für „Jahresbetrag“ der volle Betrag.
// Beispiel: Jahresbuchung Grundsteuer 73,00 €, zwei Raten zu 18,25 € verknüpft → zählt weiter (Rest 36,50 €). Ist sie
// ausgeschöpft, meldet das Ergebnis sie als `ausgeschoepft` (nur Hinweis, kein Befund).
//
// Regeln (in dieser Rangfolge für den Befund; die Begründung nennt alle zutreffenden):
// 0. Paket „abgleich“: Decken Buchungen des Monats (bzw. in ±3 Tagen; bei einer Mietzahlung in den letzten fünf Tagen auch
//    des Folgemonats) genau den Betrag, ist der Befund immer „monat“ – auch wenn das Mietkonto dadurch schon bezahlt ist.
// 1. Doppelzahlung (nur Miete): Liefe die Zahlung nach dem Mietkonto zuerst auf einen Monat nach dem Monat des
//    Umsatzes – bei Zahlung in den letzten fünf Tagen des Monats nach dem Folgemonat –, sind alle Monate bis dahin
//    bezahlt. Beispiel: Zahlung am 20.11., Mietkonto bezahlt bis Dezember → liefe auf Januar → „Doppelzahlung?“.
// 2. Selber Monat: Je Teil gibt es eine Buchung dieser Kategorie im Kalendermonat des Umsatzes (oder ±3 Tage mit
//    gleichem Betrag, auch über den Monatswechsel). Beispiel: Hausgeld 310,00 € am 15.11., von Hand gebucht am 01.11. →
//    „möglicherweise schon gebucht“. Sind die Buchungen des Monats selbst Sammelbuchungen (Regel 3), gilt Regel 3.
// 3. Jahresbetrag: Je Teil gibt es im Jahr eine Buchung dieser Kategorie, deren Betrag mindestens das Dreifache des
//    Teils ist oder deren Beschreibung „Jahr…“ bzw. „jährlich“ nennt (nur zusätzlich zur Betragsregel). Beispiel: Zins
//    201,40 € einer Rate, im Jahr schon „Zinsen laut Jahreskontoauszug“ 2.468,12 € → „Jahresbetrag erfasst“.
//    Paket „konto3“: Für eine Zeile einer Grundsteuer-Aufteilung an einer Einheit mit erfasster Jahres-Grundsteuer
//    (`Teil.jahresCent`) ist die Zeile oft nur ein Bruchteil einer Rate; verglichen wird dann mit einem Viertel des
//    Jahresbetrags: Befund erst ab dem Dreifachen dieser Viertelrate (4 × Buchung ≥ 3 × Jahresbetrag, also ≥ 75 %),
//    mit „Jahr…“/„jährlich“ in der Beschreibung ab mehr als der Viertelrate. Beispiel: Jahresbetrag 186,40 €
//    (Viertelrate 46,60 €), Zeile 15,22 €: eine Quartalsrate von Hand 46,60 € → kein Befund; die Jahresbuchung
//    186,40 € → „Jahresbetrag erfasst“. Paket „sperre“: Dasselbe gilt für einen nicht aufgeteilten Grundsteuer-Umsatz
//    an einer Einheit mit erfasster Jahres-Grundsteuer des Umsatzjahres (`pruefeSchonGebucht`). Beispiel: Jahresbetrag
//    186,40 €, von Hand gebuchte Quartalsrate 46,60 €, Umsatz 15,22 € (Teilbetrag) → kein Befund (nach der Betragsregel
//    allein wäre 46,60 € ≥ 3 × 15,22 € ein „Jahresbetrag“); die Jahresbuchung 186,40 € → Befund. Ohne erfassten
//    Jahresbetrag und für alle anderen Kategorien gilt die Regel wie oben.
//    Paket „abgleich“ – Sammelbuchungen allgemein: Mehrere Buchungen, die höchstens drei Tage auseinanderliegen, zählen
//    zusammen (Hausgeld 1.000,00 € und Zuführung zur Rücklage 600,00 € am 31.12. ← Quartalsrate 400,00 €), ebenso Zins und
//    Tilgung ab dem Doppelten der Rate. Kandidaten sind alle Sammelbuchungen der Kategorien, dazu bei einer
//    Darlehensrate ein Entgelt der Bank („Sonstiges“, z. B. Kontoauszugspreis) in ±3 Tagen.
// 4. Paket „abgleich“ – gleicher Betrag (`findeGleichenBetrag`), unabhängig von Art und Kategorie des Vorschlags: eine Buchung am
//    Ort mit genau diesem Rest oder zwei bis vier Buchungen eines Tages (bzw. eines Mietverhältnisses im selben Monat), die
//    zusammen genau den Betrag ergeben. Fenster: laufende Zahlungen (Miete, Vorauszahlung, Hausgeld, Zins, Tilgung,
//    Grundsteuer) ±10 Tage, alles andere (Rechnung, Sonderumlage, Nachzahlung, Guthaben) ±31 Tage. Beispiel: Rechnung
//    380,00 € am 12.03. gebucht, abgebucht am 18.03. → „gleicher Betrag“; dieselbe Rechnung im Vorjahr → nichts.
// Verknüpfungs-Kandidaten, die erste passende Gruppe: (a) gleicher Betrag in ±3 Tagen (eine Buchung oder alle eines
// Tages zusammen), (b) gleicher Betrag im Monat (eine Buchung oder alle des Monats zusammen), (c) die Sammelbuchungen,
// (d) die Buchungen des Monats.

import { TAG_MS } from "@/lib/datum";

export const BEFUNDE = ["doppelzahlung", "monat", "jahresbetrag", "gleicher_betrag"] as const;
export type Befund = (typeof BEFUNDE)[number];
/** Befund einer Zeile einer Aufteilung (Mieten werden nicht aufgeteilt) */
export type ZeilenBefund = Exclude<Befund, "doppelzahlung">;

export interface VorhBuchung {
  id: string;
  datum: Date;
  betragCent: number;
  kategorie: string;
  beschreibung: string | null;
  /** noch nicht durch Umsätze bezahlter Rest (fehlt = der ganze Betrag) */
  restCent?: number;
  /** Ort als Schlüssel (nur für Regel 4) */
  ort?: string;
  mietverhaeltnisId?: string | null;
  /** außerhalb der Orte, die die Person ändern darf: zählt für den Befund, wird aber nicht genannt */
  verdeckt?: boolean;
}

export interface Teil {
  kategorie: string;
  betragCent: number;
  /** Grundsteuer an einer Einheit (Aufteilungs-Zeile „konto3“ bzw. einzelner Umsatz „sperre“): erfasste Jahres-Grundsteuer (Regel 3) */
  jahresCent?: number;
}

/** Regel 3: ist die Buchung ein erfasster Jahresbetrag zu diesem Teil? */
export function istJahresbetrag(b: Pick<VorhBuchung, "betragCent" | "beschreibung">, t: Teil): boolean {
  const text = b.beschreibung !== null && JAHRESTEXT.test(b.beschreibung);
  if (t.jahresCent !== undefined && t.jahresCent > 0) return 4 * b.betragCent >= 3 * t.jahresCent || (text && 4 * b.betragCent > t.jahresCent);
  return b.betragCent >= 3 * t.betragCent || (text && b.betragCent > t.betragCent);
}

export interface VorhErgebnis {
  befund: Befund | null;
  /** Kandidaten zum Verknüpfen (leer = keine) */
  kandidaten: string[];
  /** Regel 2: erste Buchung des Monats (für die Begründung) */
  monat: VorhBuchung | null;
  /** Regel 3: der erfasste Jahresbetrag */
  jahresbetrag: VorhBuchung | null;
  /** Regel 1: erster bedienter Monat „JJJJ-MM“ und Grenzmonat */
  doppelzahlung: { ersterMonat: string; grenzMonat: string } | null;
  /** Regel 4 */
  gleicherBetrag?: VorhBuchung | null;
  /** die Kandidaten decken genau den Betrag */
  exakt?: boolean;
  /** kein Befund, aber eine Sammelbuchung dieses Zeitraums ist durch andere Umsätze schon ausgeschöpft */
  ausgeschoepft?: VorhBuchung | null;
  /** ohne bekanntes Ziel über alle Orte gesucht: der Ort ist offen */
  ortUnsicher?: boolean;
}

const monatKey = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
const JAHRESTEXT = /\bjahr|jährlich|jaehrlich/i;
const ENTGELT = /kontoausz|konto(?:f(?:ü|ue)hr|preis)|entgelt|geb(?:ü|ue)hr/i;
const restVon = (b: VorhBuchung) => b.restCent ?? b.betragCent;
const abstand = (b: VorhBuchung, d: Date) => Math.abs(b.datum.getTime() - d.getTime());

/** Regel 1: Grenzmonat einer Mietzahlung (Monat des Umsatzes, in den letzten fünf Tagen der Folgemonat). */
export function grenzMonat(datum: Date): string {
  const j = datum.getUTCFullYear();
  const m = datum.getUTCMonth();
  const letzter = new Date(Date.UTC(j, m + 1, 0)).getUTCDate();
  return datum.getUTCDate() > letzter - 5 ? monatKey(new Date(Date.UTC(j, m + 1, 1))) : monatKey(datum);
}

function gruppeMitSumme(liste: readonly VorhBuchung[], betrag: number, schluessel: (b: VorhBuchung) => string): string[] {
  const einzeln = liste.find((b) => restVon(b) === betrag);
  if (einzeln) return [einzeln.id];
  const je = new Map<string, VorhBuchung[]>();
  for (const b of liste) je.set(schluessel(b), [...(je.get(schluessel(b)) ?? []), b]);
  for (const g of je.values()) if (g.length > 1 && g.reduce((s, b) => s + restVon(b), 0) === betrag) return g.map((b) => b.id);
  return [];
}

/** Buchungen, die höchstens drei Tage auseinanderliegen (Regel 3). */
function buendel(liste: readonly VorhBuchung[]): VorhBuchung[][] {
  const aus: VorhBuchung[][] = [];
  for (const b of [...liste].sort((a, x) => a.datum.getTime() - x.datum.getTime())) {
    const letzte = aus.at(-1);
    if (letzte && b.datum.getTime() - letzte.at(-1)!.datum.getTime() <= 3 * TAG_MS) letzte.push(b);
    else aus.push([b]);
  }
  return aus;
}

const summe = (liste: readonly VorhBuchung[]) => liste.reduce((s, b) => s + b.betragCent, 0);

/** Regel 3: die Sammelbuchungen des Jahres zu den Teilen (die erste ist die der Begründung). */
export function sammelbuchungen(betrag: number, teile: readonly Teil[], imJahr: readonly VorhBuchung[]): VorhBuchung[] {
  const treffer = new Set<VorhBuchung>();
  for (const t of teile) {
    if (t.betragCent <= 0) continue;
    const kat = imJahr.filter((b) => b.kategorie === t.kategorie);
    for (const b of kat) if (istJahresbetrag(b, t)) treffer.add(b);
    if (t.jahresCent === undefined) for (const g of buendel(kat)) if (g.length > 1 && summe(g) >= 3 * t.betragCent) for (const b of g) treffer.add(b);
  }
  const kategorien = new Set(teile.map((t) => t.kategorie));
  const alle = imJahr.filter((b) => kategorien.has(b.kategorie));
  // Zins und Tilgung zusammen: ab dem Doppelten der Rate
  if (kategorien.has("TILGUNG")) for (const g of buendel(alle)) if (new Set(g.map((b) => b.kategorie)).size > 1 && summe(g) >= 2 * betrag) for (const b of g) treffer.add(b);
  if (treffer.size === 0) return [];
  // dazu, was mit einer Sammelbuchung zusammen erfasst ist (z. B. Zuführung zur Rücklage) oder selbst „Jahr“ nennt
  const erste = [...treffer];
  for (const b of alle) if ((b.beschreibung !== null && JAHRESTEXT.test(b.beschreibung)) || erste.some((x) => abstand(b, x.datum) <= 3 * TAG_MS)) treffer.add(b);
  return [...treffer];
}

/** Alle Mengen aus höchstens `max` Buchungen, deren Reste zusammen genau den Betrag ergeben (bis zu zehn Buchungen). */
export function genaueMengen(betrag: number, liste: readonly VorhBuchung[], max = 4): VorhBuchung[][] {
  if (liste.length > 10) return [];
  const aus: VorhBuchung[][] = [];
  for (let maske = 1; maske < 1 << liste.length; maske++) {
    const m = liste.filter((_, i) => maske & (1 << i));
    if (m.length <= max && m.reduce((s, b) => s + restVon(b), 0) === betrag) aus.push(m);
  }
  return aus;
}

const LAUFEND = new Set(["MIETE", "NEBENKOSTEN_VORAUSZAHLUNG", "DARLEHENSZINSEN", "TILGUNG", "GRUNDSTEUER"]);
/** Regel 4: größter Abstand in Tagen je Kategorie und Richtung (Hausgeld als Einnahme ist ein Guthaben, keine laufende Zahlung). */
export const fensterTage = (kategorie: string, eingang: boolean) => (LAUFEND.has(kategorie) || (kategorie === "HAUSGELD" && !eingang) ? 10 : 31);
export const MAX_FENSTER_TAGE = 31;

/** Regel 4 (siehe Dateikopf): die nächstliegende Buchung bzw. Menge von Buchungen mit genau diesem Betrag. */
export function findeGleichenBetrag(u: { datum: Date; betragCent: number }, buchungen: readonly VorhBuchung[]): VorhBuchung[] {
  const betrag = Math.abs(u.betragCent);
  const nah = buchungen
    .filter((b) => restVon(b) > 0 && abstand(b, u.datum) <= fensterTage(b.kategorie, u.betragCent > 0) * TAG_MS)
    .sort((a, b) => abstand(a, u.datum) - abstand(b, u.datum) || a.id.localeCompare(b.id));
  const einzeln = nah.find((b) => restVon(b) === betrag);
  if (einzeln) return [einzeln];
  const gruppen = new Map<string, VorhBuchung[]>();
  for (const b of nah) {
    for (const k of [`${b.ort ?? ""}|${b.datum.getTime()}`, ...(b.mietverhaeltnisId ? [`mv:${b.mietverhaeltnisId}|${monatKey(b.datum)}`] : [])]) gruppen.set(k, [...(gruppen.get(k) ?? []), b]);
  }
  for (const g of gruppen.values()) {
    const [m] = genaueMengen(betrag, g);
    if (m) return m;
  }
  return [];
}

export function pruefeVorhanden(
  u: { datum: Date; betragCent: number },
  teile: readonly Teil[],
  buchungen: readonly VorhBuchung[],
  miete?: { ersterMonat: string | null; /** Monat, für den die Zahlung gilt (Vorgabe: `grenzMonat`) */ zielMonat?: string },
): VorhErgebnis {
  const betrag = Math.abs(u.betragCent);
  const kategorien = new Set(teile.map((t) => t.kategorie));
  const passend = buchungen.filter((b) => kategorien.has(b.kategorie)).sort((a, b) => a.datum.getTime() - b.datum.getTime() || a.id.localeCompare(b.id));
  const eigene = passend.filter((b) => restVon(b) > 0);
  const nah = eigene.filter((b) => abstand(b, u.datum) <= 3 * TAG_MS);
  const imMonat = eigene.filter((b) => monatKey(b.datum) === monatKey(u.datum));
  const jahr = u.datum.getUTCFullYear();
  const imJahr = (b: VorhBuchung) => b.datum.getUTCFullYear() === jahr;

  // Regel 1
  let doppelzahlung: VorhErgebnis["doppelzahlung"] = null;
  if (miete?.ersterMonat && /^\d{4}-\d{2}$/.test(miete.ersterMonat) && miete.ersterMonat > grenzMonat(u.datum)) {
    doppelzahlung = { ersterMonat: miete.ersterMonat, grenzMonat: grenzMonat(u.datum) };
  }
  // Regel 3
  const sammel = sammelbuchungen(betrag, teile, eigene.filter(imJahr));
  const jahresbetrag = sammel[0] ?? null;
  // Regel 2 und Kandidaten (a), (b)
  let kandidaten = gruppeMitSumme(nah, betrag, (b) => String(b.datum.getTime()));
  const zielMonat = miete ? (miete.zielMonat ?? grenzMonat(u.datum)) : null;
  if (kandidaten.length === 0 && zielMonat) kandidaten = gruppeMitSumme(eigene.filter((b) => monatKey(b.datum) === zielMonat), betrag, () => "monat");
  if (kandidaten.length === 0) kandidaten = gruppeMitSumme(imMonat, betrag, () => "monat");
  const exakt = kandidaten.length > 0;
  const einzelne = imMonat.filter((b) => !sammel.includes(b));
  // Der letzte Rest einer Sammelbuchung ist genau diese Rate: weiter „Jahresbetrag“, nicht „im Monat gebucht“
  const letzterRest = exakt && kandidaten.every((id) => sammel.some((b) => b.id === id && restVon(b) < b.betragCent));
  const monat = letzterRest ? null : exakt ? eigene.find((b) => kandidaten.includes(b.id))! : teile.some((t) => einzelne.some((b) => b.kategorie === t.kategorie)) ? einzelne[0] : null;
  if (exakt) doppelzahlung = null;

  if (kandidaten.length === 0 && sammel.length > 0) {
    const entgelt = kategorien.has("DARLEHENSZINSEN")
      ? buchungen.filter((b) => b.kategorie === "SONSTIGE" && restVon(b) > 0 && restVon(b) < betrag && abstand(b, u.datum) <= 3 * TAG_MS && !!b.beschreibung && ENTGELT.test(b.beschreibung))
      : [];
    kandidaten = [...sammel, ...entgelt].map((b) => b.id);
  }
  if (kandidaten.length === 0) kandidaten = imMonat.map((b) => b.id);

  const befund: Befund | null = doppelzahlung ? "doppelzahlung" : monat ? "monat" : jahresbetrag ? "jahresbetrag" : null;
  // Hinweis: Sammelbuchung vorhanden, aber schon ganz durch Umsätze bezahlt
  const ausgeschoepft = befund ? null : (sammelbuchungen(betrag, teile, passend.filter((b) => imJahr(b) && restVon(b) === 0))[0] ?? null);
  return { befund, kandidaten, monat, jahresbetrag, doppelzahlung, exakt, ausgeschoepft };
}

export interface MieteTreffer {
  /** genau eine Menge vorhandener Buchungen passt */
  eindeutig: VorhBuchung[] | null;
  mehrere: boolean;
}

/**
 * Paket „abgleich“: Welche vorhandenen Buchungen eines Mietverhältnisses sind genau diese Mietzahlung? Gesucht wird im
 * Monat, für den die Zahlung gilt (`zielMonat`), und in ±3 Tagen. Eindeutig nur, wenn genau eine Menge den Betrag ergibt
 * und sie aus einer Miete, höchstens einer Vorauszahlung und höchstens einem Abrechnungsergebnis besteht.
 * Beispiel: 610,00 € am 02.12. ← 430,00 € + 180,00 € am 01.12. → eindeutig. Zusätzlich 610,00 € Miete am 03.12. → mehrere.
 */
export function findeMiete(u: { datum: Date; betragCent: number }, buchungen: readonly VorhBuchung[], zielMonat: string): MieteTreffer {
  const offen = buchungen.filter((b) => restVon(b) > 0 && ["MIETE", "NEBENKOSTEN_VORAUSZAHLUNG", "NEBENKOSTEN_ABRECHNUNG"].includes(b.kategorie));
  const mengen = new Map<string, VorhBuchung[]>();
  for (const liste of [offen.filter((b) => monatKey(b.datum) === zielMonat), offen.filter((b) => abstand(b, u.datum) <= 3 * TAG_MS)]) {
    if (liste.length > 10) return { eindeutig: null, mehrere: true };
    for (const m of genaueMengen(u.betragCent, liste, 10)) mengen.set(m.map((b) => b.id).sort().join(","), m);
  }
  if (mengen.size !== 1) return { eindeutig: null, mehrere: mengen.size > 1 };
  const [m] = [...mengen.values()];
  const zahl = (k: string) => m.filter((b) => b.kategorie === k).length;
  const einfach = zahl("MIETE") === 1 && zahl("NEBENKOSTEN_VORAUSZAHLUNG") <= 1 && zahl("NEBENKOSTEN_ABRECHNUNG") <= 1;
  return { eindeutig: einfach ? m : null, mehrere: false };
}
