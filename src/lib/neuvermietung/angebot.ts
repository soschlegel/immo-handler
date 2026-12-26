// Angebot einer Neuvermietung (Paket „neuvermietung“). Reine Funktionen und feste Texte; geladen wird es nur über
// src/server/neuvermietung/angebot.ts.
//
// Vorauszahlung: Das Angebot führt kalte Nebenkosten, Heizkosten (mit zentralem Warmwasser) und – selten – Haushaltsstrom getrennt, weil
// öffentliche Stellen Unterkunft und Heizung getrennt prüfen (§ 22 Abs. 1 SGB II, gesetze-im-internet.de, Stand 26.12.2026) und Haushaltsstrom
// nicht dazu zählt, sondern zum Regelbedarf (§ 20 Abs. 1 SGB II). Alles andere (Links, Exposé, Mietverhältnis) rechnet mit der Summe.
//   Beispiel: 120,00 € kalt + 80,00 € Heizung = 200,00 €; nur 200,00 € kalt = 200,00 €; alles leer = keine Angabe (nie 0).
// Bruttokaltmiete = Kaltmiete + kalte Nebenkosten.
//   Beispiel: 600,00 € + 120,00 € = 720,00 €. Ist die Aufteilung noch ungeprüft, nennt die App keine.

import { formatiereDatum } from "@/lib/datum";
import { euroText } from "@/lib/geld";

export interface AngebotWerte {
  kaltmieteCent: number | null;
  kalteNebenkostenCent: number | null;
  heizkostenCent: number | null;
  haushaltsstromCent: number | null;
  kautionCent: number | null;
  freiAb: Date | null;
}

export const TIERE = ["JA", "NEIN", "ABSPRACHE"] as const;
export type Tiere = (typeof TIERE)[number];
export const TIERE_TEXT: Record<Tiere, string> = { JA: "erlaubt", NEIN: "nicht erlaubt", ABSPRACHE: "nach Absprache" };

export const EINKOMMENS_FRAGEN = ["SCHWELLE", "BETRAG"] as const;
export const EINKOMMENS_FRAGE_TEXT = {
  SCHWELLE: "Nur, ob ein Betrag zusammen erreicht wird (ja oder nein)",
  BETRAG: "Betrag je künftigem Vertragspartner",
} as const;

type Vorauszahlung = Pick<AngebotWerte, "kalteNebenkostenCent" | "heizkostenCent" | "haushaltsstromCent">;

/** Summe der Vorauszahlung; null ohne jede Angabe. */
export function vorauszahlungCent(a: Vorauszahlung): number | null {
  const teile = [a.kalteNebenkostenCent, a.heizkostenCent, a.haushaltsstromCent];
  return teile.every((t) => t === null) ? null : teile.reduce<number>((s, t) => s + (t ?? 0), 0);
}

/** Kaltmiete + kalte Nebenkosten; null, solange etwas fehlt oder Heizkosten in den kalten stecken könnten. */
export function bruttokaltmieteCent(a: Pick<AngebotWerte, "kaltmieteCent" | "kalteNebenkostenCent"> & { aufteilungPruefen: boolean }): number | null {
  return a.kaltmieteCent === null || a.kalteNebenkostenCent === null || a.aufteilungPruefen ? null : a.kaltmieteCent + a.kalteNebenkostenCent;
}

/** Kalte Nebenkosten und Heizkosten bekannt: Nur dann darf die Aufteilung irgendwo stehen. */
export function aufgeteilt<T extends Vorauszahlung>(a: T): a is T & { kalteNebenkostenCent: number; heizkostenCent: number } {
  return a.kalteNebenkostenCent !== null && a.heizkostenCent !== null;
}

export function gesamtmieteCent(a: AngebotWerte): number | null {
  const n = vorauszahlungCent(a);
  return a.kaltmieteCent === null || n === null ? null : a.kaltmieteCent + n;
}

/** „690,00 € kalt + 210,00 € Nebenkosten · frei ab 01.02.2027“ */
export function angebotKurz(a: AngebotWerte): string {
  const n = vorauszahlungCent(a);
  if (a.kaltmieteCent === null) return "noch kein Angebot";
  return [`${euroText(a.kaltmieteCent)} kalt${n === null ? "" : ` + ${euroText(n)} Nebenkosten`}`, a.freiAb && `frei ab ${formatiereDatum(a.freiAb)}`].filter(Boolean).join(" · ");
}

export type Fehlend = "vermieter" | "kaltmiete" | "nebenkosten" | "aufteilung" | "bedingungen" | "expose" | "abschluss";

/** „Was noch fehlt“ an einer offenen Neuvermietung, das Wichtigste zuerst. */
export function wasFehlt(o: { angebot: AngebotWerte & { aufteilungPruefen: boolean }; vermieterVollstaendig: boolean; exposeVorhanden: boolean; vertragGeschlossen: boolean; /** im Vertragsentwurf stünde noch etwas als offen */ bedingungenOffen: boolean }): Fehlend[] {
  const n = vorauszahlungCent(o.angebot);
  return [
    o.vertragGeschlossen && ("abschluss" as const),
    !o.vermieterVollstaendig && ("vermieter" as const),
    o.angebot.kaltmieteCent === null && ("kaltmiete" as const),
    n === null && ("nebenkosten" as const),
    n !== null && o.angebot.aufteilungPruefen && ("aufteilung" as const),
    o.bedingungenOffen && ("bedingungen" as const),
    !o.exposeVorhanden && ("expose" as const),
  ].filter((x) => x !== false);
}
