// Vorschlag einer Vergleichsmiete (Paket „kauf2“): was die KI aus einem Mietspiegel liest bzw. was übernommen wird.
// Gespeichert als JSON am Vorschlag (`Auslesevorschlag.daten`, Art VERGLEICHSMIETE). Reine Funktionen.

import { z } from "zod";
import { spannenFehler } from "./vergleichsmiete";

export const vergleichsmieteVorschlagSchema = z
  .object({
    vonCent: z.number().int().min(0).max(100_000),
    bisCent: z.number().int().min(0).max(100_000),
    mittelCent: z.number().int().min(0).max(100_000).nullable(),
    /** z. B. „Mietspiegel Leipzig 2025, Baualter 1991–2002, 60–80 m², mittlere Lage“ */
    quelle: z.string().trim().max(300).nullable(),
    /** Stand des Mietspiegels (JJJJ-MM-TT) */
    stand: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
    /** verwendete Tabellenzeile bzw. Fundstelle als Zitat */
    zitat: z.string().trim().max(300).nullable(),
    /** Hinweise der KI (z. B. Zu- und Abschläge, Unsicherheiten) */
    hinweis: z.string().trim().max(1000).nullable(),
  })
  .superRefine((v, ctx) => {
    const fehler = spannenFehler(v);
    if (fehler) ctx.addIssue({ code: "custom", message: fehler });
  });

export type VergleichsmieteVorschlag = z.output<typeof vergleichsmieteVorschlagSchema>;

export function leseVergleichsmieteVorschlag(roh: unknown): VergleichsmieteVorschlag | null {
  const r = vergleichsmieteVorschlagSchema.safeParse(roh);
  return r.success ? r.data : null;
}

/** Merkmale der Einheit, die die KI zum Einordnen bekommt (keine Personendaten). */
export interface MietspiegelMerkmale {
  ort: string | null;
  baujahr: number | null;
  wohnflaecheQm: number | null;
  zimmer: number | null;
  lage: string | null;
  art: string | null;
}
