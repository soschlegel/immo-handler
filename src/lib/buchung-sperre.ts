// Sperre gebundener Buchungen (Paket „sperre“, Entscheidung des Eigentümers vom 23.12.2026: „sperren mit Erklärung“).
// Eine Stelle für Löschen, Ändern und Zurücknehmen im Kontoabgleich (Dienste) und für die Buchungsliste (gebündelt je
// Seite, `src/server/dienste/buchung-sperre.ts`). Reine Funktionen; die Bedingungen für die Datenbank stehen unten.
//
// Regeln:
// 1. Abrechnung: Eine Buchung ist an eine Nebenkostenabrechnung im Status „versendet“ oder „erledigt“ gebunden, wenn
//    (a) ein Posten der Abrechnung aus ihr stammt (Herkunft `Abrechnungsposten.buchungId`, „übernommen“),
//    (b) ein Posten der Hauskosten aus ihr stammt, aus dem ein Posten der Abrechnung stammt (Mehrparteienhaus:
//        `Hauskostenposten.buchungId` → `Abrechnungsposten.hauskostenpostenId`), oder
//    (c) die Abrechnung gegen die tatsächlich gezahlten Vorauszahlungen rechnet (Grundlage „gezahlt“) und die Buchung
//        eine davon ist: Einnahme „Nebenkosten-Vorauszahlung“ am Mietverhältnis der Abrechnung mit Datum in der
//        Mietzeit des Abrechnungszeitraums (dieselbe Auswahl wie `ladeNebenkostenKontext`).
//    Nicht gebunden: Abrechnungen im Entwurf oder „erhalten“; Hausgeld-Abrechnungen (kommen von der WEG und gehen an
//    niemanden); Vorauszahlungen bei Grundlage „Soll“, „eigener Betrag“ oder älteren Abrechnungen ohne Grundlage (der
//    Betrag stammt nicht aus den Buchungen); Zahlungen einer Nachzahlung bzw. Erstattung (Kategorie
//    Nebenkostenabrechnung): Das Mietkonto verrechnet sie mit den Ergebnissen, die Abrechnung enthält sie nicht.
//    Beispiel: Abrechnung 2025 für Erika Muster versendet, Grundlage „gezahlt“, Mietzeit ganzes Jahr → die Vorauszahlung
//    vom 03.03.2025 ist gebunden, die vom 03.01.2026 nicht; im Entwurf ist keine gebunden.
// 2. Verteilung: Erhaltungsaufwand, der steuerlich auf mehrere Jahre verteilt ist (§ 82b EStDV, `verteilungJahre`),
//    ist gesperrt, sobald das erste Jahr der Verteilung (das Jahr der Zahlung) abgelaufen ist: Jahr der Zahlung kleiner
//    als das laufende Jahr (Kalendertag in Deutschland). Begründung: Erst nach Ablauf des Jahres kann dessen Teil in
//    einer Steuererklärung stehen; ändert sich danach Betrag oder Datum, passen die Teile der Folgejahre nicht mehr zum
//    erklärten. Eine Verteilung, die im laufenden Jahr beginnt, sperrt nicht. Zeitraum im Text: Jahr der Zahlung bis
//    zum letzten Jahr (mit angesetztem Rest bis zu dessen Jahr).
//    Beispiel: 3.000,00 € am 10.05.2025 auf 3 Jahre, heute 23.12.2026 → gesperrt („2025–2027“); dieselbe Ausgabe am
//    10.05.2026 → nicht gesperrt (bis zum 31.12.2026).
// 3. Was gesperrt ist: Löschen, Zurücknehmen (eine vom Umsatz angelegte Buchung) und Ändern von Art, Kategorie, Betrag,
//    Datum, Mietverhältnis und „steuerrelevant“ (der Ort ist ohnehin fest). Frei bleiben Beschreibung, Beleg,
//    § 35a-Kennzeichen mit Lohnanteil (der Posten hat seine eigene Angabe), die Verteilung selbst (Weg zum Entsperren
//    nach Regel 2) und „Rest ansetzen“.
// 4. Weg zum Entsperren (so gibt es ihn): Regel 1 – an der Abrechnung „Status ändern“ auf „Entwurf“ (oder „erhalten“):
//    Der Versandtag entfällt, ihr Ergebnis steht nicht mehr im Mietkonto, Posten und Vorauszahlungen sind wieder
//    bearbeitbar (`setzeAbrechnungsStatus`). Regel 2 – an der Buchung „Steuerlich verteilen“ auf „nicht verteilen“;
//    ist ein Rest angesetzt, erst diesen im Steuer-Report zurücknehmen.

import { jahrVon } from "@/lib/belege/jahr";

export const BINDENDE_STATUS = ["VERSENDET", "ERLEDIGT"] as const;
export type BindenderStatus = (typeof BINDENDE_STATUS)[number];

/** Bedingung für die Datenbank (Abrechnung): Regel 1 – eine Nebenkostenabrechnung, die bindet. */
export function bindendeAbrechnungBedingung() {
  return { art: "NEBENKOSTEN" as const, status: { in: [...BINDENDE_STATUS] as BindenderStatus[] } };
}

/** Bedingung für die Datenbank (Abrechnung): Regel 1 (c) – rechnet gegen die gezahlten Vorauszahlungen. */
export function vorauszahlungsAbrechnungBedingung(mietverhaeltnisIds: string[]) {
  return { ...bindendeAbrechnungBedingung(), vorauszahlungGrundlage: "GEZAHLT" as const, mietverhaeltnisId: { in: mietverhaeltnisIds } };
}

/** Bedingung für die Datenbank (Buchung): Regel 1 (a) und (b) – über die Herkunft eines Postens gebunden. */
export function herkunftGebundenBedingung() {
  const abrechnung = bindendeAbrechnungBedingung();
  return {
    OR: [{ abrechnungsposten: { some: { abrechnung } } }, { hauskostenposten: { some: { abrechnungsposten: { some: { abrechnung } } } } }],
  };
}

/** Regel 1 (c): Kandidat für gezahlte Vorauszahlungen? */
export function istVorauszahlung(b: { art: string; kategorie: string; mietverhaeltnisId: string | null }): boolean {
  return b.art === "EINNAHME" && b.kategorie === "NEBENKOSTEN_VORAUSZAHLUNG" && b.mietverhaeltnisId !== null;
}

export interface SperrBuchung {
  id: string;
  art: string;
  kategorie: string;
  datum: Date;
  mietverhaeltnisId: string | null;
  verteilungJahre: number | null;
  restAnsetzenJahr: number | null;
}

export interface BindendeAbrechnung {
  id: string;
  jahr: number;
  status: BindenderStatus;
  /** Mieter (nur, wenn die Abrechnung im Bereich liegt), sonst null */
  fuer: string | null;
  /** Verweis auf die Abrechnung (nur im Bereich) */
  href: string | null;
  /** Regel 1 (a)/(b): Buchungen, aus denen ein Posten stammt */
  herkunft: readonly string[];
  /** Regel 1 (c): Grundlage „gezahlt“ – Mietverhältnis und Mietzeit im Zeitraum */
  vorauszahlungen: { mietverhaeltnisId: string; von: Date; bis: Date } | null;
}

export type Sperre =
  | { grund: "abrechnung"; meldung: string; abrechnungId: string; href: string | null }
  | { grund: "verteilung"; meldung: string; von: number; bis: number };

/** Regel 1: die erste Abrechnung, an die die Buchung gebunden ist (oder null). */
export function abrechnungsBindung(b: SperrBuchung, abrechnungen: readonly BindendeAbrechnung[]): BindendeAbrechnung | null {
  for (const a of abrechnungen) {
    if (a.herkunft.includes(b.id)) return a;
    const v = a.vorauszahlungen;
    if (v && istVorauszahlung(b) && b.mietverhaeltnisId === v.mietverhaeltnisId && b.datum.getTime() >= v.von.getTime() && b.datum.getTime() <= v.bis.getTime()) return a;
  }
  return null;
}

/** Regel 2: Zeitraum der Verteilung, wenn ihr erstes Jahr abgelaufen ist (sonst null). */
export function verteilungsSperre(b: Pick<SperrBuchung, "datum" | "verteilungJahre" | "restAnsetzenJahr">, laufendesJahr: number): { von: number; bis: number } | null {
  if (!b.verteilungJahre || b.verteilungJahre < 2) return null;
  const von = jahrVon(b.datum);
  if (von >= laufendesJahr) return null;
  const letztes = von + b.verteilungJahre - 1;
  const bis = b.restAnsetzenJahr && b.restAnsetzenJahr > von && b.restAnsetzenJahr < letztes ? b.restAnsetzenJahr : letztes;
  return { von, bis };
}

/** Text Regel 1 (Grund und Weg). */
export function abrechnungsMeldung(a: Pick<BindendeAbrechnung, "jahr" | "status" | "fuer">): string {
  const zustand = a.status === "ERLEDIGT" ? "erledigten" : "versendeten";
  return `Diese Buchung steht in der ${zustand} Nebenkostenabrechnung ${a.jahr}${a.fuer ? ` für ${a.fuer}` : ""} – erst die Abrechnung auf „Entwurf“ zurücksetzen (an der Abrechnung „Status ändern“).`;
}

/** Text Regel 2 (Grund und Weg). */
export function verteilungsMeldung(v: { von: number; bis: number }, restAngesetzt: boolean): string {
  const weg = restAngesetzt
    ? "erst den angesetzten Rest im Steuer-Report zurücknehmen und dann die Verteilung aufheben"
    : "erst die Verteilung aufheben (Buchung bearbeiten, „Steuerlich verteilen“ auf „nicht verteilen“)";
  return `Diese Buchung ist steuerlich auf ${v.von}–${v.bis} verteilt, ${v.von} ist abgelaufen – ${weg}.`;
}

/** Regeln 1 und 2: die Sperre der Buchung (Abrechnung zuerst) oder null. */
export function sperreVon(b: SperrBuchung, abrechnungen: readonly BindendeAbrechnung[], laufendesJahr: number): Sperre | null {
  const a = abrechnungsBindung(b, abrechnungen);
  if (a) return { grund: "abrechnung", meldung: abrechnungsMeldung(a), abrechnungId: a.id, href: a.href };
  const v = verteilungsSperre(b, laufendesJahr);
  if (v) return { grund: "verteilung", meldung: verteilungsMeldung(v, b.restAnsetzenJahr !== null), ...v };
  return null;
}

/** Regel 3: Felder, die bei einer gesperrten Buchung gleich bleiben müssen, mit Bezeichnung für die Meldung. */
export const GESPERRTE_FELDER = {
  art: "Art",
  kategorie: "Kategorie",
  betragCent: "Betrag",
  datum: "Datum",
  mietverhaeltnisId: "Mietverhältnis",
  steuerrelevant: "„steuerrelevant“",
} as const;

export type GesperrteWerte = { art: string; kategorie: string; betragCent: number; datum: Date; mietverhaeltnisId: string | null; steuerrelevant: boolean };

/** Regel 3: welche gesperrten Felder ändern sich (Bezeichnungen, leer = keins)? */
export function geaenderteGesperrteFelder(alt: GesperrteWerte, neu: GesperrteWerte): string[] {
  const gleich = (k: keyof GesperrteWerte) => (k === "datum" ? alt.datum.getTime() === neu.datum.getTime() : (alt[k] ?? null) === (neu[k] ?? null));
  return (Object.keys(GESPERRTE_FELDER) as (keyof GesperrteWerte)[]).filter((k) => !gleich(k)).map((k) => GESPERRTE_FELDER[k]);
}

/** Meldung beim Ändern: welche Felder und warum. */
export function aenderungsMeldung(felder: readonly string[], s: Sperre): string {
  const liste = felder.length === 1 ? felder[0] : `${felder.slice(0, -1).join(", ")} und ${felder[felder.length - 1]}`;
  return `${liste} ${felder.length === 1 ? "lässt" : "lassen"} sich nicht mehr ändern. ${s.meldung}`;
}
