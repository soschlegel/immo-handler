// Verteilung größerer Erhaltungsaufwendungen auf zwei bis fünf Jahre (Paket „steuer“). Reine Funktionen in Cent.
//
// Rechtsstand (vom Hauptagenten am 22.12.2026 nachgelesen): § 82b EStDV – größere Aufwendungen für die Erhaltung von
// Gebäuden, die nicht zu einem Betriebsvermögen gehören und überwiegend Wohnzwecken dienen, können abweichend von
// § 11 Abs. 2 EStG gleichmäßig auf zwei bis fünf Jahre verteilt werden (Wahlrecht). Wird das Gebäude im
// Verteilungszeitraum veräußert, in ein Betriebsvermögen eingebracht oder nicht mehr zur Einkunftserzielung genutzt,
// ist der noch nicht berücksichtigte Teil in diesem Jahr als Werbungskosten abzusetzen. Mehrere Eigentümer verteilen
// auf denselben Zeitraum (in der App: eine Angabe an der Buchung, je Eigentümer nur der Anteil).
//
// Regeln:
// 1. Das Jahr der Zahlung ist das erste Jahr. Je Jahr der gleiche Teil = Betrag / Jahre abgerundet auf ganze Cent;
//    der Restcent kommt im letzten Jahr dazu. Beispiel: 1.000,00 € auf 3 Jahre → 333,33 €, 333,33 €, 333,34 €.
// 2. „Rest ansetzen im Jahr R“ (Entscheidung des Anwenders, z. B. Ende der Vermietung im Verteilungszeitraum): Im Jahr
//    R zählt der ganze noch offene Betrag (die Teile von R bis zum letzten Jahr), danach nichts mehr. Die App setzt den
//    Rest nie von selbst an; sie weist im Steuer-Report darauf hin.
//    Beispiel: 1.000,00 € auf 3 Jahre ab 2025, Rest in 2026 → 2025: 333,33 €, 2026: 666,67 €, 2027: 0 €.
// 3. Außerhalb des Zeitraums 0.

export const VERTEILUNG_JAHRE = [2, 3, 4, 5] as const;

export interface Verteilung {
  betragCent: number;
  /** Jahr der Zahlung */
  zahlJahr: number;
  jahre: number;
  restAnsetzenJahr: number | null;
}

export interface VerteilungsTeil {
  cent: number;
  /** 1 = Jahr der Zahlung */
  nummer: number;
  jahre: number;
  /** Teil enthält den angesetzten Rest (Regel 2) */
  rest: boolean;
}

/** Regel 1: Teil im n-ten Jahr (1-basiert) ohne Rest-Ansatz. */
function teil(betragCent: number, jahre: number, nummer: number): number {
  const gleich = Math.floor(betragCent / jahre);
  return nummer === jahre ? betragCent - gleich * (jahre - 1) : gleich;
}

/** Regeln 1–3: Teil im Kalenderjahr; null außerhalb des Zeitraums oder nach dem angesetzten Rest. */
export function verteilungImJahr(v: Verteilung, jahr: number): VerteilungsTeil | null {
  const nummer = jahr - v.zahlJahr + 1;
  if (nummer < 1 || nummer > v.jahre) return null;
  if (v.restAnsetzenJahr !== null && jahr > v.restAnsetzenJahr) return null;
  if (v.restAnsetzenJahr === jahr) {
    let summe = 0;
    for (let n = nummer; n <= v.jahre; n++) summe += teil(v.betragCent, v.jahre, n);
    return { cent: summe, nummer, jahre: v.jahre, rest: true };
  }
  return { cent: teil(v.betragCent, v.jahre, nummer), nummer, jahre: v.jahre, rest: false };
}

/** Noch nicht berücksichtigter Teil nach dem Jahr (für den Hinweis „Rest in diesem Jahr ansetzen“). */
export function offenNach(v: Verteilung, jahr: number): number {
  let summe = 0;
  for (let n = jahr - v.zahlJahr + 2; n <= v.jahre; n++) if (n >= 1) summe += teil(v.betragCent, v.jahre, n);
  return summe;
}

/** Letztes Jahr des Verteilungszeitraums. */
export function letztesJahr(v: Pick<Verteilung, "zahlJahr" | "jahre">): number {
  return v.zahlJahr + v.jahre - 1;
}
