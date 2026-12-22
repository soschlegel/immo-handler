// Lineare Gebäude-AfA für Wohngebäude nach § 7 Abs. 4 Satz 1 EStG als Vorgabe für den Kaufrechner.
//
// STAND 22.12.2026, an der Quelle nachgelesen: § 7 Abs. 4 Satz 1 Nr. 2 EStG auf gesetze-im-internet.de
// (Buchst. a: fertiggestellt nach dem 31.12.2022 → 3 %; Buchst. b: vor dem 01.01.2023 und nach dem 31.12.1924 → 2 %;
// Buchst. c: vor dem 01.01.1925 → 2,5 %); je Szenario überschreibbar.
//   Fertigstellung vor 1925:              2,5 % (40 Jahre)
//   Fertigstellung 1925 bis 31.12.2022:   2,0 % (50 Jahre)
//   Fertigstellung ab 01.01.2023:         3,0 % (33 Jahre)
// Maßgeblich ist das Jahr der Fertigstellung; der Rechner kennt nur das Baujahr und nimmt es dafür. Nicht
// berücksichtigt: degressive AfA für Neubauten (§ 7 Abs. 5a EStG), Sonder-AfA (§ 7b EStG), kürzere tatsächliche
// Nutzungsdauer (Gutachten), Denkmal-AfA (§ 7i EStG). Ohne Baujahr gilt 2,0 %.

export const AFA_STAND = "22.12.2026";

export interface AfaRegel {
  /** gilt für Baujahre bis einschließlich (null = ohne Grenze) */
  bisBaujahr: number | null;
  satzBp: number;
  text: string;
}

export const AFA_REGELN: readonly AfaRegel[] = [
  { bisBaujahr: 1924, satzBp: 250, text: "Fertigstellung vor 1925: 2,5 %" },
  { bisBaujahr: 2022, satzBp: 200, text: "Fertigstellung 1925 bis 2022: 2 %" },
  { bisBaujahr: null, satzBp: 300, text: "Fertigstellung ab 2023: 3 %" },
];

export const AFA_OHNE_BAUJAHR_BP = 200;

/** Regel zum Baujahr (ohne Baujahr: null). */
export function afaRegel(baujahr: number | null | undefined): AfaRegel | null {
  if (baujahr === null || baujahr === undefined) return null;
  return AFA_REGELN.find((r) => r.bisBaujahr === null || baujahr <= r.bisBaujahr) ?? null;
}

/** Vorgabe für den AfA-Satz aus dem Baujahr. */
export function afaVorgabeBp(baujahr: number | null | undefined): number {
  return afaRegel(baujahr)?.satzBp ?? AFA_OHNE_BAUJAHR_BP;
}
