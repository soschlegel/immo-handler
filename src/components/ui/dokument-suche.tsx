"use client";

// Suche der Dokumentauswahl auf dem Server: Der Rahmen der Verwaltung reicht die beiden Server Actions herein. So kennt der Baustein
// (und damit jedes Formular) keinen Code der Verwaltung; im Eingang der Mieter gibt es die Suche nicht.

import { createContext, useContext, useState, type ReactNode } from "react";
import type { DokumentEintrag } from "@/lib/dokumente/eintrag";

export interface DokumentSuche {
  suche: (quelle: string, o: { suche?: string; ab?: number; id?: string }) => Promise<{ eintraege: DokumentEintrag[]; naechste: number | null; fehler?: true }>;
  /** Titel und Ort eines gespeicherten Dokuments außerhalb der Auswahl; null, wenn es fehlt oder nicht im Bereich liegt */
  verknuepftes: (id: string) => Promise<DokumentEintrag | null>;
}

const OHNE: DokumentSuche = {
  suche: async () => ({ eintraege: [], naechste: null, fehler: true }),
  verknuepftes: async () => null,
};

const Kontext = createContext<DokumentSuche>(OHNE);

export function DokumentSucheAnbieter({ children, ...aktionen }: DokumentSuche & { children: ReactNode }) {
  // Beim ersten Zeichnen festhalten: Ein Neuladen der Seitendaten liefert neue Funktionen für dieselben Aktionen.
  const [fest] = useState<DokumentSuche>(aktionen);
  return <Kontext.Provider value={fest}>{children}</Kontext.Provider>;
}

export const useDokumentSuche = (): DokumentSuche => useContext(Kontext);
