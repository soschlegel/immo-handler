// Wohnfläche in Hundertstel m² (ganze Zahl) für Rechnungen in Cent und Basispunkten (Paket „pflege3“: vorher an
// fünf Stellen ausgeschrieben). Reine Funktion.

/** Quadratmeter (Prisma-Decimal, Zahl oder Text) → Hundertstel m², gerundet; ohne Wert null. */
export function hundertstelQm(qm: { toNumber(): number } | number | string | null | undefined): number | null {
  if (qm === null || qm === undefined) return null;
  return Math.round((typeof qm === "object" ? qm.toNumber() : Number(qm)) * 100);
}
