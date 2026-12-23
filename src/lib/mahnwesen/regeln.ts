// Mahnwesen (Paket „kaution“): offene Beträge für Zahlungserinnerung und Mahnung, „erledigt durch Zahlung am …“ und der
// Hinweis auf die Schwelle zur außerordentlichen Kündigung. Reine Funktionen über das gerechnete Mietkonto
// (`src/lib/mietkonto/`), Geld in Cent, Kalendertage um 00:00 UTC. Nichts wird gespeichert außer dem Schreiben selbst.
//
// Rechtsstand (nachgelesen vom Hauptagenten am 22.12.2026 auf gesetze-im-internet.de):
// - § 286 Abs. 1 und Abs. 2 Nr. 1 BGB: Verzug durch Mahnung nach Fälligkeit; keine Mahnung nötig, wenn für die Leistung
//   eine Zeit nach dem Kalender bestimmt ist – bei der Miete der dritte Werktag (§ 556b Abs. 1 BGB). Die Schreiben
//   dienen der Klarheit und dem Nachweis.
// - § 288 Abs. 1 BGB (Verzugszinsen): Die App rechnet keine Verzugszinsen und keine Mahngebühren (Entscheidung des
//   Eigentümers).
// - § 543 Abs. 2 Satz 1 Nr. 3, § 569 Abs. 3 Nr. 1 BGB: außerordentliche Kündigung möglich bei Verzug für zwei
//   aufeinanderfolgende Termine mit einem Betrag, der die Miete für einen Monat übersteigt, oder über mehr als zwei
//   Termine mit einem Betrag, der die Miete für zwei Monate erreicht. Die App zeigt nur einen sachlichen Hinweis
//   („bitte rechtlich prüfen lassen“), erzeugt kein Kündigungsschreiben und droht in den Mustertexten keine Kündigung an.
//
// Regeln:
// 1. Offene Beträge eines Schreibens: alle rückständigen Forderungen des Mietkontos (nach der Schonfrist) mit offenem
//    Betrag, ohne erledigte Abrechnungen, älteste zuerst; Rückstand = ihre Summe.
// 2. Frist: Vorgabe 10 Tage (Zahlungserinnerung) bzw. 7 Tage (Mahnung) nach dem Datum des Schreibens, änderbar.
// 3. „Mahnung erstellen“ gibt es, wenn eine Zahlungserinnerung vorliegt, die noch nicht erledigt ist, und ein Rückstand
//    besteht.
// 4. Erledigt durch Zahlung am T: der früheste Tag T einer gezählten Zahlung, ab dem alle Forderungen des Schreibens
//    gedeckt sind (das Konto wird mit den Zahlungen bis T gerechnet). Beispiel: Erinnerung über Oktober (900 €), Zahlung
//    500 € am 20.10. und 400 € am 02.11. → erledigt durch Zahlung am 02.11.
// 5. Schwelle zur Kündigung (nur Hinweis): a) die Mieten zweier aufeinanderfolgender Monate sind rückständig offen und
//    zusammen mehr als eine Monatsmiete offen; oder b) seit dem ersten rückständig offenen Monat sind mehr als zwei
//    Termine vergangen (einschließlich des laufenden fälligen) und offen ist mindestens das Doppelte einer Monatsmiete.
//    Monatsmiete = Kaltmiete plus Vorauszahlung der heute gültigen Mietstufe (bitte rechtlich prüfen lassen).
//    Beispiel: Monatsmiete 900 €, Oktober 900 € und November 100 € offen → a) 1.000 € > 900 € → Hinweis.

import type { KontoGrundlage } from "@/lib/mietkonto/forderungen";
import { berechneKonto } from "@/lib/mietkonto/konto";
import type { Posten, Zahlung } from "@/lib/mietkonto/verrechnung";

export const MAHN_ARTEN = ["ERINNERUNG", "MAHNUNG"] as const;
export type MahnArt = (typeof MAHN_ARTEN)[number];
export const MAHN_ART_TEXT: Record<MahnArt, string> = { ERINNERUNG: "Zahlungserinnerung", MAHNUNG: "Mahnung" };
export const FRIST_VORGABE: Record<MahnArt, number> = { ERINNERUNG: 10, MAHNUNG: 7 };

export const VERSAND_WEGE = ["POST", "EMAIL", "PERSOENLICH"] as const;
export type VersandWeg = (typeof VERSAND_WEGE)[number];
export const VERSAND_TEXT: Record<VersandWeg, string> = { POST: "Post", EMAIL: "E-Mail", PERSOENLICH: "persönlich" };

export interface OffenerPosten {
  schluessel: string;
  offenCent: number;
  faelligAm: Date;
}

/** Regel 1. */
export function offenePosten(posten: readonly Posten[]): OffenerPosten[] {
  return posten
    .filter((p) => p.rueckstaendig && p.offenCent > 0 && !p.erledigt)
    .map((p) => ({ schluessel: p.schluessel, offenCent: p.offenCent, faelligAm: p.faelligAm }));
}

/** Regel 3. */
export function mahnungMoeglich(verlauf: readonly { art: MahnArt; erledigtAm: Date | null }[], rueckstandCent: number): boolean {
  return rueckstandCent > 0 && verlauf.some((v) => v.art === "ERINNERUNG" && v.erledigtAm === null);
}

/** Regel 4: Tag der Zahlung, mit der alle Forderungen des Schreibens gedeckt sind; null, solange etwas offen ist. */
export function erledigtDurchZahlungAm(
  grundlage: KontoGrundlage,
  zahlungen: readonly (Zahlung & { vorKonto?: boolean })[],
  schluessel: readonly string[],
  p: { stichtag: Date; schonfristTage: number },
): Date | null {
  if (schluessel.length === 0) return null;
  const gesucht = new Set(schluessel);
  const gedeckt = (bis: number | null) => {
    const k = berechneKonto(grundlage, bis === null ? zahlungen : zahlungen.filter((z) => z.datum.getTime() <= bis), p);
    const betroffen = k.posten.filter((x) => gesucht.has(x.schluessel));
    // Eine Forderung, die es nicht mehr gibt (z. B. geänderte Miete), gilt als gedeckt.
    return betroffen.every((x) => x.offenCent === 0);
  };
  if (!gedeckt(null)) return null;
  const tage = [...new Set(zahlungen.filter((z) => z.betragCent > 0 && !z.vorKonto).map((z) => z.datum.getTime()))].sort((a, b) => a - b);
  for (const t of tage) if (gedeckt(t)) return new Date(t);
  return null;
}

export interface Schwelle {
  erreicht: boolean;
  /** a: zwei aufeinanderfolgende Termine; b: mehr als zwei Termine */
  fall: "a" | "b" | null;
  offenCent: number;
  monatsmieteCent: number;
}

const monatIndex = (p: Posten) => (p.jahr ?? 0) * 12 + (p.monat0 ?? 0);

/** Regel 5. */
export function kuendigungsSchwelle(posten: readonly Posten[], monatsmieteCent: number): Schwelle {
  const mieten = posten.filter((p) => p.art === "MIETE" && p.faellig).sort((a, b) => monatIndex(a) - monatIndex(b));
  const offen = mieten.filter((p) => p.rueckstaendig && p.offenCent > 0);
  const offenCent = offen.reduce((s, p) => s + p.offenCent, 0);
  const ergebnis = (fall: Schwelle["fall"]): Schwelle => ({ erreicht: fall !== null, fall, offenCent, monatsmieteCent });
  if (monatsmieteCent <= 0 || offen.length === 0) return ergebnis(null);
  for (let i = 1; i < offen.length; i++) {
    if (monatIndex(offen[i]) === monatIndex(offen[i - 1]) + 1 && offen[i].offenCent + offen[i - 1].offenCent > monatsmieteCent) return ergebnis("a");
  }
  const termine = mieten.filter((p) => monatIndex(p) >= monatIndex(offen[0])).length;
  if (termine > 2 && offenCent >= 2 * monatsmieteCent) return ergebnis("b");
  return ergebnis(null);
}

/** Ob von den Forderungen eines Schreibens heute noch etwas offen ist (Gegenstück zu Regel 4 ohne Datum). */
export function nochOffen(posten: readonly Posten[], schluessel: readonly string[]): boolean {
  const gesucht = new Set(schluessel);
  return posten.some((p) => gesucht.has(p.schluessel) && p.offenCent > 0 && !p.erledigt);
}

/** Gespeicherte Posten eines Schreibens (JSON) lesen; Unlesbares fällt weg. */
export function lesePosten(json: unknown): OffenerPosten[] {
  if (!Array.isArray(json)) return [];
  return json.flatMap((x) => {
    if (!x || typeof x !== "object") return [];
    const o = x as Record<string, unknown>;
    if (typeof o.schluessel !== "string" || typeof o.offenCent !== "number" || typeof o.faelligAm !== "string") return [];
    const d = new Date(`${o.faelligAm}T00:00:00Z`);
    return Number.isNaN(d.getTime()) ? [] : [{ schluessel: o.schluessel, offenCent: o.offenCent, faelligAm: d }];
  });
}
