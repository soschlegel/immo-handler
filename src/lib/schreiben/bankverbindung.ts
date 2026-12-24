// Bankverbindung in Schreiben an Mieter (Pakete „einstieg2“ und „schreiben2“): eine Regel für Nebenkostenabrechnung,
// Zahlungserinnerung, Mahnung, Kautionsabrechnung und die Prüfung „Vermieter ohne Bankverbindung“ unter Einrichten. Reine
// Funktion.
//
// Reihenfolge (die erste vorhandene IBAN gilt):
// 1. abweichende Bankverbindung der Einheit,
// 2. abweichende Bankverbindung des Wohnobjekts,
// 3. Vermieter der Einheit in fester Reihenfolge (`vermieterDerEinheit`: wirksame Eigentümer, größter Anteil zuerst),
// 4. ist kein Eigentümer zugeordnet, die Angaben des Betreibers (sie stehen dann in derselben Liste).
// Hat ein zugeordneter Eigentümer keine IBAN, springt das Konto des Betreibers nicht ein: Sonst ginge Geld still an
// jemand anderen. Ohne IBAN schreiben die Schreiben „auf das Ihnen bekannte Konto“ (`kontoText` in ./brief.ts).

import type { BriefBank } from "./brief";

export interface Bankangaben {
  iban: string | null;
  kontoinhaber: string | null;
  bank: string | null;
}

export type BankQuelle = "einheit" | "objekt" | "vermieter";

/** Abweichende Bankverbindungen an der Einheit und an ihrem Wohnobjekt. */
export interface OrtsBank {
  einheit: Bankangaben | null;
  objekt: Bankangaben | null;
}

/** Geltende Bankverbindung mit Herkunft; null, wenn nirgends eine IBAN steht. */
export function geltendeBank(ort: OrtsBank, vermieter: readonly Bankangaben[]): (BriefBank & { quelle: BankQuelle }) | null {
  const kandidaten: [BankQuelle, Bankangaben | null][] = [["einheit", ort.einheit], ["objekt", ort.objekt], ...vermieter.map((v): [BankQuelle, Bankangaben] => ["vermieter", v])];
  for (const [quelle, b] of kandidaten) if (b?.iban) return { iban: b.iban, kontoinhaber: b.kontoinhaber, bank: b.bank, quelle };
  return null;
}

/** Bankverbindung für ein Schreiben (ohne Herkunft). */
export function bankFuerSchreiben(ort: OrtsBank, vermieter: readonly Bankangaben[]): BriefBank | null {
  const g = geltendeBank(ort, vermieter);
  return g ? { iban: g.iban, kontoinhaber: g.kontoinhaber, bank: g.bank } : null;
}
