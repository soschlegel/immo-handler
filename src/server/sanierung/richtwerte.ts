// Wirksame Richtwerte der Sanierungsschätzung (Paket „kauf3“): Anpassungen des Betreibers aus `RichtwertAnpassung`.
// Ohne Rechteprüfung – nur aus geprüften Diensten aufrufen (die Werte sind keine personenbezogenen Daten).

import type { Richtwert } from "@/lib/sanierung/bauteile";
import { db } from "@/server/db";

export async function ladeRichtwerte(): Promise<Map<string, Richtwert>> {
  const zeilen = await db.richtwertAnpassung.findMany({ select: { bauteil: true, vonCent: true, bisCent: true } });
  return new Map(zeilen.map((z) => [z.bauteil, { vonCent: z.vonCent, bisCent: z.bisCent }]));
}
