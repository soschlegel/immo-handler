// Absetzung für Abnutzung (AfA) eines Gebäudes je Kalenderjahr aus einer Abschreibungsreihe (Paket „steuer“).
// Reine Funktionen in Cent und Basispunkten; Kalendertage nur über getUTC….
//
// Rechtsstand (vom Hauptagenten am 22.12.2026 auf gesetze-im-internet.de nachgelesen):
// - § 7 Abs. 4 Satz 1 Nr. 2 EStG: Gebäude, fertiggestellt nach dem 31.12.2022: 3 %; vor dem 01.01.2023 und nach dem
//   31.12.1924: 2 %; vor dem 01.01.1925: 2,5 % der Anschaffungs- oder Herstellungskosten, bis zur vollen Absetzung.
//   Die Sätze und ihre Vorgabe aus dem Baujahr stehen nur in `src/lib/kaufrechner/afa.ts` (`afaVorgabeBp`, Stand dort).
//   Satz 2 (kürzere tatsächliche Nutzungsdauer) rechnet die App nicht; der Satz ist je Reihe überschreibbar.
// - § 7 Abs. 1 Satz 4 EStG: Im Jahr der Anschaffung oder Herstellung vermindert sich der Betrag um je ein Zwölftel
//   für jeden vollen Monat, der dem Monat der Anschaffung vorangeht. BITTE PRÜFEN: § 7 Abs. 4 verweist im Wortlaut
//   nicht ausdrücklich auf diesen Satz; die monatsgenaue Rechnung im ersten und im letzten Jahr ist die Entscheidung
//   des Eigentümers („monatsgenau“).
//
// Regeln:
// 1. Jahresbetrag = Bemessungsgrundlage × Satz (Basispunkte / 10 000).
// 2. Monate im Jahr: im Jahr des Beginns ab dem Monat des Beginns (er zählt voll), im Jahr des Endes (Ende der
//    Vermietung oder Veräußerung) bis einschließlich zum Monat des Endes, sonst 12. Vor dem Beginn und nach dem Ende 0.
// 3. Betrag im Jahr = Bemessung × Satz × Monate / 12 / 10 000, kaufmännisch auf ganze Cent gerundet; nie mehr als der
//    Restwert (Bemessung − Beträge aller Vorjahre). Ist der Restwert 0, endet die Reihe.
//    Beispiel: 300.000,00 € zu 2 %, Beginn 15.04.2024 → 2024: 9 Monate = 4.500,00 €; 2025: 6.000,00 €.
//    Beispiel Restwert: 1.000,00 € zu 50 %, Beginn 01.01.2024 → 2024: 500,00 €, 2025: 500,00 €, 2026: 0 €.
// 4. Selbstnutzung im Jahr: Die Beträge der Vorjahre zählen für den Restwert voll (die Abnutzung läuft weiter);
//    abziehbar ist der Betrag nur anteilig wie die übrigen Kosten (`anteiligCent`, im Steuer-Report an einer Stelle).

import { anteil } from "@/lib/kaufrechner/rechnen";
import { formatiereBp } from "@/lib/prozent";
import { euroText } from "@/lib/geld";

export interface Abschreibungsreihe {
  id: string;
  bezeichnung: string;
  bemessungCent: number;
  satzBp: number;
  beginn: Date;
  ende: Date | null;
}

export interface AfaJahr {
  /** abziehbarer Betrag im Jahr vor einer Selbstnutzung (Regel 3) */
  cent: number;
  monate: number;
  /** Summe der Beträge aller Vorjahre */
  vorjahreCent: number;
  /** Restwert zu Beginn des Jahres */
  restwertCent: number;
  /** durch den Restwert begrenzt (letzter Betrag) */
  begrenzt: boolean;
}

/** Regel 2: Monate der Reihe im Kalenderjahr (0 bis 12). */
export function afaMonate(r: Pick<Abschreibungsreihe, "beginn" | "ende">, jahr: number): number {
  const beginnJahr = r.beginn.getUTCFullYear();
  if (jahr < beginnJahr) return 0;
  const endeJahr = r.ende ? r.ende.getUTCFullYear() : null;
  if (endeJahr !== null && jahr > endeJahr) return 0;
  const von = jahr === beginnJahr ? r.beginn.getUTCMonth() + 1 : 1;
  const bis = r.ende && jahr === endeJahr ? r.ende.getUTCMonth() + 1 : 12;
  return Math.max(0, bis - von + 1);
}

function betragOhneGrenze(r: Abschreibungsreihe, monate: number): number {
  return anteil(r.bemessungCent, r.satzBp * monate, 120_000);
}

/** Regeln 1–3: Betrag der Reihe im Jahr; null vor dem Beginn, nach dem Ende oder wenn nichts mehr abzuschreiben ist. */
export function afaImJahr(r: Abschreibungsreihe, jahr: number): AfaJahr | null {
  if (r.bemessungCent <= 0 || r.satzBp <= 0) return null;
  let vorjahre = 0;
  for (let j = r.beginn.getUTCFullYear(); j < jahr; j++) {
    vorjahre += Math.min(betragOhneGrenze(r, afaMonate(r, j)), r.bemessungCent - vorjahre);
    if (vorjahre >= r.bemessungCent) break;
  }
  const monate = afaMonate(r, jahr);
  const rest = r.bemessungCent - vorjahre;
  if (monate === 0 || rest <= 0) return null;
  const voll = betragOhneGrenze(r, monate);
  return { cent: Math.min(voll, rest), monate, vorjahreCent: vorjahre, restwertCent: rest, begrenzt: voll > rest };
}

/** „So gerechnet“-Text zu einem Jahresbetrag. */
export function afaText(r: Abschreibungsreihe, a: AfaJahr): string {
  const grund = `${euroText(r.bemessungCent)} × ${formatiereBp(r.satzBp, "ohneNullen")}`;
  const monate = a.monate === 12 ? "" : ` × ${a.monate}/12 Monate`;
  const grenze = a.begrenzt ? ` – begrenzt auf den Restwert ${euroText(a.restwertCent)}` : "";
  return `${grund}${monate} = ${euroText(a.cent)}${grenze}`;
}
