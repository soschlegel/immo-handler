// Kaution (Paket „kaution“): Stand, Teilzahlungs-Soll und Hinweise. Reine Funktionen auf Kalendertagen (00:00 UTC,
// nur getUTC…), Geld in ganzen Cent. Ergebnisse werden nie gespeichert.
//
// Rechtsstand (nachgelesen vom Hauptagenten am 22.12.2026 auf gesetze-im-internet.de):
// - § 551 Abs. 1 BGB: Die Sicherheit darf höchstens das Dreifache der auf einen Monat entfallenden Miete betragen, ohne
//   die als Pauschale oder Vorauszahlung ausgewiesenen Betriebskosten.
// - § 551 Abs. 2 BGB: Der Mieter darf in drei gleichen monatlichen Teilzahlungen leisten; die erste ist zu Beginn des
//   Mietverhältnisses fällig, die weiteren zusammen mit den unmittelbar folgenden Mietzahlungen.
// - § 551 Abs. 3 BGB: Die Erträge der Anlage stehen dem Mieter zu und erhöhen die Sicherheit.
// - § 569 Abs. 2a BGB: Ein wichtiger Grund zur Kündigung liegt vor, wenn der Mieter mit einer Sicherheitsleistung in Höhe
//   eines Betrags im Verzug ist, der der zweifachen Monatsmiete (ohne Betriebskosten) entspricht. Die App zeigt das nur
//   als Hinweis („bitte rechtlich prüfen lassen“) und erzeugt nichts dazu.
// - § 548 Abs. 1 BGB: Ersatzansprüche des Vermieters wegen Veränderungen oder Verschlechterungen der Mietsache verjähren
//   in sechs Monaten ab Rückgabe. Eine feste gesetzliche Frist für die Rückzahlung der Kaution nennt die App nicht.
//
// Regeln:
// 1. Stand: eingezahlt = Σ Einzahlungen, Zinsen = Σ Zinsgutschriften, einbehalten = Σ Einbehalte (davon vorläufig: Grund
//    „noch ausstehende Nebenkostenabrechnung“), zurückgezahlt = Σ Rückzahlungen; Guthaben (noch beim Vermieter) =
//    eingezahlt + Zinsen − einbehalten − zurückgezahlt; offen gegenüber dem vereinbarten Betrag = max(0, vereinbart −
//    eingezahlt). Beispiel: vereinbart 1.800 €, eingezahlt 1.200 €, Zinsen 3,10 € → Guthaben 1.203,10 €, offen 600 €.
// 2. Teilzahlungs-Soll (§ 551 Abs. 2): drei gleiche Raten; Restcent der Teilung trägt die erste Rate. Fällig: Rate 1
//    am Mietbeginn, Raten 2 und 3 mit den Mieten der beiden folgenden Kalendermonate (dritter Werktag, Regel des
//    Mietkontos `dritterWerktag`). Beispiel: 1.000,00 €, Beginn 01.03.2026 → 333,34 € am 01.03., 333,33 € am 03.04.,
//    333,33 € am 06.05.2026. Nur bei einer Geldkaution (Kautionskonto, bar/sonstige), nicht bei einer Bürgschaft.
// 3. Nicht vollständig eingegangen: Summe der Raten, deren Fälligkeit + Schonfrist des Mietkontos vor dem Stichtag liegt,
//    größer als eingezahlt. Offen = Differenz, „seit“ = Fälligkeit der ersten nicht gedeckten Rate (Einzahlungen decken
//    die Raten der Reihe nach). Beispiel oben, Stichtag 20.05.2026, Schonfrist 7, eingezahlt 666,67 € → Rate 3 ist
//    erst ab dem 14.05. rückständig: offen 333,33 € seit 06.05.2026.
// 4. Höchstbetrag (nur Hinweis): vereinbart > 3 × Kaltmiete der ersten Mietstufe. Beispiel: Kaltmiete 600 €, Kaution
//    1.900 € → Hinweis (Grenze 1.800 €).
// 5. Schwelle § 569 Abs. 2a (nur Hinweis): rückständiger Teil nach Regel 3 ≥ 2 × Kaltmiete der ersten Mietstufe.
//    Beispiel: Kaltmiete 600 €, Kaution 1.800 € in Raten, keine Einzahlung, Stichtag nach der zweiten Rate + Schonfrist
//    → 1.200 € rückständig ≥ 1.200 € → Hinweis.
// 6. Status (gerechnet, nie gespeichert; erweitert im Paket „kaution2“), der erste zutreffende gilt:
//    a) „zurückgezahlt“: kein Guthaben und kein vorläufiger Einbehalt mehr, und entweder ist abgerechnet (Schreiben) oder
//       das Mietverhältnis ist beendet (Ende ≤ Stichtag) und es gab mindestens eine Rückzahlung oder einen Einbehalt.
//       Das Schreiben „Abrechnung der Mietkaution“ ist dafür nicht nötig.
//    b) „als erledigt markiert“: ein Mensch oder Assistent hat die Kaution mit Datum und Begründung als erledigt markiert
//       und das Mietverhältnis ist beendet. Ein Guthaben bleibt sichtbar. Läuft das Mietverhältnis wieder (Ende entfernt
//       oder verschoben), gilt die Markierung nicht.
//    c) „abgerechnet“: abgerechnet, aber noch ein Guthaben oder ein vorläufiger Einbehalt.
//    d) sonst „offen“ – auch bei Guthaben 0 in einem laufenden Mietverhältnis.
//    Beispiel: Ende 31.03.2026, eingezahlt 1.800 €, einbehalten 300 € (Schaden), zurückgezahlt 1.500 €, kein Schreiben →
//    „zurückgezahlt“; mit 1.400 € zurückgezahlt bleibt sie offen (Guthaben 100 €), bis sie als erledigt markiert ist.
// 7. „Noch abzurechnen“ (Hinweis mit § 548 BGB am Mietverhältnis und Erinnerung) gibt es nur beim Status „offen“ eines
//    beendeten Mietverhältnisses (`nochAbzurechnen`).

import { sortiereStufen } from "@/lib/mietkonto/stufen";
import { istRueckstaendig } from "@/lib/mietkonto/verrechnung";
import { dritterWerktag } from "@/lib/mietkonto/werktage";

export const KAUTION_ANLAGEN = ["KAUTIONSKONTO", "BUERGSCHAFT", "SONSTIGE"] as const;
export type KautionAnlage = (typeof KAUTION_ANLAGEN)[number];
export const ANLAGE_TEXT: Record<KautionAnlage, string> = {
  KAUTIONSKONTO: "Sparbuch oder Kautionskonto",
  BUERGSCHAFT: "Bürgschaft",
  SONSTIGE: "bar oder sonstige",
};

export const BEWEGUNG_ARTEN = ["EINZAHLUNG", "ZINSEN", "EINBEHALT", "RUECKZAHLUNG"] as const;
export type BewegungArt = (typeof BEWEGUNG_ARTEN)[number];
export const BEWEGUNG_TEXT: Record<BewegungArt, string> = {
  EINZAHLUNG: "Einzahlung des Mieters",
  ZINSEN: "Zinsgutschrift",
  EINBEHALT: "Einbehalt",
  RUECKZAHLUNG: "Rückzahlung an den Mieter",
};

export const EINBEHALT_GRUENDE = ["MIETE", "NEBENKOSTEN", "SCHADEN", "NK_AUSSTEHEND", "SONSTIGES"] as const;
export type EinbehaltGrund = (typeof EINBEHALT_GRUENDE)[number];
export const GRUND_TEXT: Record<EinbehaltGrund, string> = {
  MIETE: "offene Miete",
  NEBENKOSTEN: "Nachzahlung aus einer Nebenkostenabrechnung",
  SCHADEN: "Schäden an der Mietsache",
  NK_AUSSTEHEND: "noch ausstehende Nebenkostenabrechnung (vorläufig)",
  SONSTIGES: "Sonstiges",
};

export interface Bewegung {
  datum: Date;
  art: BewegungArt;
  betragCent: number;
  grund?: EinbehaltGrund | null;
}

export interface KautionsStand {
  vereinbartCent: number | null;
  eingezahltCent: number;
  zinsenCent: number;
  einbehaltenCent: number;
  vorlaeufigCent: number;
  zurueckgezahltCent: number;
  guthabenCent: number;
  offenCent: number;
}

const summe = (l: readonly Bewegung[], art: BewegungArt) => l.filter((b) => b.art === art).reduce((s, b) => s + b.betragCent, 0);

/** Regel 1. */
export function kautionsStand(vereinbartCent: number | null, bewegungen: readonly Bewegung[]): KautionsStand {
  const eingezahltCent = summe(bewegungen, "EINZAHLUNG");
  const zinsenCent = summe(bewegungen, "ZINSEN");
  const einbehaltenCent = summe(bewegungen, "EINBEHALT");
  const vorlaeufigCent = bewegungen.filter((b) => b.art === "EINBEHALT" && b.grund === "NK_AUSSTEHEND").reduce((s, b) => s + b.betragCent, 0);
  const zurueckgezahltCent = summe(bewegungen, "RUECKZAHLUNG");
  return {
    vereinbartCent,
    eingezahltCent,
    zinsenCent,
    einbehaltenCent,
    vorlaeufigCent,
    zurueckgezahltCent,
    guthabenCent: eingezahltCent + zinsenCent - einbehaltenCent - zurueckgezahltCent,
    offenCent: Math.max(0, (vereinbartCent ?? 0) - eingezahltCent),
  };
}

export interface Rate {
  nummer: 1 | 2 | 3;
  betragCent: number;
  faelligAm: Date;
}

/** Ob für die Anlage Raten und Eingänge in Geld gelten (nicht bei einer Bürgschaft). */
export function istGeldkaution(anlage: KautionAnlage | null | undefined): boolean {
  return anlage !== "BUERGSCHAFT";
}

/** Regel 2: drei gleiche Raten (Restcent auf der ersten). Leer ohne vereinbarten Betrag. */
export function ratenplan(vereinbartCent: number | null, beginn: Date): Rate[] {
  if (!vereinbartCent || vereinbartCent <= 0) return [];
  const teil = Math.floor(vereinbartCent / 3);
  const erste = vereinbartCent - 2 * teil;
  const folge = (n: number) => {
    const j = beginn.getUTCFullYear();
    const m = beginn.getUTCMonth() + n;
    return dritterWerktag(j + Math.floor(m / 12), m % 12);
  };
  return [
    { nummer: 1, betragCent: erste, faelligAm: beginn },
    { nummer: 2, betragCent: teil, faelligAm: folge(1) },
    { nummer: 3, betragCent: teil, faelligAm: folge(2) },
  ];
}

export interface Rueckstand {
  offenCent: number;
  seit: Date;
  /** Raten, die zum Stichtag (nach der Schonfrist) fällig sind */
  faelligeRaten: number;
}

/** Regel 3: rückständiger Teil der Kaution (null, wenn nichts rückständig ist). */
export function kautionRueckstand(raten: readonly Rate[], eingezahltCent: number, p: { stichtag: Date; schonfristTage: number }): Rueckstand | null {
  const faellig = raten.filter((r) => istRueckstaendig(r.faelligAm, p.stichtag, p.schonfristTage));
  const soll = faellig.reduce((s, r) => s + r.betragCent, 0);
  if (soll <= eingezahltCent) return null;
  let gedeckt = eingezahltCent;
  let seit = faellig[0].faelligAm;
  for (const r of faellig) {
    if (gedeckt >= r.betragCent) {
      gedeckt -= r.betragCent;
      continue;
    }
    seit = r.faelligAm;
    break;
  }
  return { offenCent: soll - eingezahltCent, seit, faelligeRaten: faellig.length };
}

/** Regel 4: Grenze des § 551 Abs. 1 (3 × Kaltmiete der ersten Mietstufe) und ob der vereinbarte Betrag sie übersteigt. */
export function hoechstbetrag(vereinbartCent: number | null, ersteKaltmieteCent: number): { grenzeCent: number; ueberschritten: boolean } {
  const grenzeCent = 3 * ersteKaltmieteCent;
  return { grenzeCent, ueberschritten: (vereinbartCent ?? 0) > grenzeCent };
}

/** Regel 5: Schwelle des § 569 Abs. 2a (rückständig ≥ 2 × Kaltmiete der ersten Mietstufe). */
export function schwelleSicherheit(rueckstand: Rueckstand | null, ersteKaltmieteCent: number): boolean {
  return !!rueckstand && ersteKaltmieteCent > 0 && rueckstand.offenCent >= 2 * ersteKaltmieteCent;
}

export type KautionStatus = "offen" | "abgerechnet" | "zurueckgezahlt" | "erledigt";
export const STATUS_TEXT: Record<KautionStatus, string> = { offen: "offen", abgerechnet: "abgerechnet", zurueckgezahlt: "zurückgezahlt", erledigt: "als erledigt markiert" };

/** Mietverhältnis beendet? Der letzte Tag zählt schon dazu (wie bei der Erinnerung „Kaution abrechnen“). */
export function istBeendet(ende: Date | null, stichtag: Date): boolean {
  return ende !== null && ende.getTime() <= stichtag.getTime();
}

export interface KautionLage {
  /** Tag des Schreibens „Abrechnung der Mietkaution“ */
  abgerechnetAm: Date | null;
  /** Tag der ausdrücklichen Markierung „erledigt“ */
  erledigtAm: Date | null;
  ende: Date | null;
}

/** Regel 6. */
export function kautionStatus(
  lage: KautionLage,
  stand: Pick<KautionsStand, "guthabenCent" | "vorlaeufigCent" | "zurueckgezahltCent" | "einbehaltenCent">,
  stichtag: Date,
): KautionStatus {
  const beendet = istBeendet(lage.ende, stichtag);
  const nichtsUebrig = stand.guthabenCent <= 0 && stand.vorlaeufigCent <= 0;
  if (nichtsUebrig && (lage.abgerechnetAm || (beendet && (stand.zurueckgezahltCent > 0 || stand.einbehaltenCent > 0)))) return "zurueckgezahlt";
  if (lage.erledigtAm && beendet) return "erledigt";
  return lage.abgerechnetAm ? "abgerechnet" : "offen";
}

/** Regel 7. */
export function nochAbzurechnen(
  lage: KautionLage,
  stand: KautionsStand,
  stichtag: Date,
): boolean {
  if (!istBeendet(lage.ende, stichtag) || kautionStatus(lage, stand, stichtag) !== "offen") return false;
  return stand.guthabenCent > 0 || stand.vorlaeufigCent > 0 || (stand.vereinbartCent ?? 0) > 0;
}

/** Ende der Frist des § 548 Abs. 1 BGB: sechs Monate nach der Rückgabe (gleicher Kalendertag, sonst Monatsletzter). */
export function verjaehrungNachRueckgabe(rueckgabe: Date): Date {
  const j = rueckgabe.getUTCFullYear();
  const m = rueckgabe.getUTCMonth() + 6;
  const ziel = new Date(Date.UTC(j, m, rueckgabe.getUTCDate()));
  if (ziel.getUTCDate() !== rueckgabe.getUTCDate()) return new Date(Date.UTC(j, m + 1, 0));
  return ziel;
}

/** Kaltmiete der ersten Mietstufe (Grundlage für Höchstbetrag und Schwelle); ohne Stufen die heutige Kaltmiete. */
export function ersteKaltmiete(mv: { kaltmieteCent: number; mietstufen: readonly { gueltigAb: Date; kaltmieteCent: number }[] }): number {
  return sortiereStufen(mv.mietstufen.map((s) => ({ ...s, nebenkostenVorauszahlungCent: null })))[0]?.kaltmieteCent ?? mv.kaltmieteCent;
}
