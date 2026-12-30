"use client";

// Vorgänge für das Feld „Vorgang“ (./vorgang-feld.tsx): Der Rahmen der Verwaltung reicht die Server Action herein, wie bei der Suche der
// Dokumentauswahl. So kennt kein Formular Code der Verwaltung; im Mieter-Image gibt es das Feld nicht.

import { createContext, useContext, useState, type ReactNode } from "react";
import type { VorgangEintragArt, VorgangsAuswahl } from "@/lib/vorgang/auswahl";

export type LadeVorgaenge = (o: { ort: string; eintrag: { art: VorgangEintragArt; id: string } | null; auchErledigte: boolean }) => Promise<VorgangsAuswahl | null>;

const Kontext = createContext<LadeVorgaenge>(async () => null);

export function VorgangSucheAnbieter({ lade, children }: { lade: LadeVorgaenge; children: ReactNode }) {
  // Beim ersten Zeichnen festhalten: Ein Neuladen der Seitendaten liefert eine neue Funktion für dieselbe Aktion.
  const [fest] = useState<LadeVorgaenge>(() => lade);
  return <Kontext.Provider value={fest}>{children}</Kontext.Provider>;
}

export const useVorgangSuche = (): LadeVorgaenge => useContext(Kontext);
