"use client";

// Persönliche Einstellungen für Client-Komponenten (Paket „ansicht“). Der Rahmen reicht sie aus der Sitzung herunter; ohne Rahmen
// (Mieterbereich, öffentliche Seiten) gelten die Vorgaben. Server-Komponenten fragen `sichtbarFuer(akteur)`.

import { createContext, use, type ReactNode } from "react";
import type { Ansicht } from "@/lib/ansicht/bereiche";

export interface Persoenlich {
  ansicht: Ansicht;
  zuschnittVorschlagen: boolean;
}

const Kontext = createContext<Persoenlich>({ ansicht: "BEIDES", zuschnittVorschlagen: true });

export function PersoenlichProvider({ wert, children }: { wert: Persoenlich; children: ReactNode }) {
  return <Kontext value={wert}>{children}</Kontext>;
}

export const usePersoenlich = () => use(Kontext);
