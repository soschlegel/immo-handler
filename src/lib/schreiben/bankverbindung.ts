// Bankverbindung in Schreiben an Mieter (Paket „einstieg2“): eine Regel für Schreiben, Nebenkostenabrechnung und die
// Prüfung „Vermieter ohne Bankverbindung“ unter Einrichten. Reine Funktion.
//
// Regel: Es gilt die erste IBAN in der festen Reihenfolge der Vermieter einer Einheit (`vermieterDerEinheit`:
// wirksame Eigentümer, größter Anteil zuerst, sonst der Betreiber). Hat keiner eine IBAN, schreiben die Schreiben
// „auf das Ihnen bekannte Konto“ (`kontoText` in ./brief.ts).

import type { BriefBank } from "./brief";

export function bankFuerSchreiben(vermieter: readonly { iban: string | null; kontoinhaber: string | null; bank: string | null }[]): BriefBank | null {
  const konto = vermieter.find((v) => v.iban);
  return konto ? { iban: konto.iban!, kontoinhaber: konto.kontoinhaber, bank: konto.bank } : null;
}
