// Farbe des Abzeichens je Zustand eines Bauteils (Paket „kauf3“), für Server- und Client-Komponenten.

import type { AbzeichenTon } from "@/components/ui/abzeichen";
import type { Zustand } from "@/lib/sanierung/schaetzung";

export const ZUSTAND_TON: Record<Zustand, AbzeichenTon> = { UNBEKANNT: "neutral", GUT: "erfolg", MITTELFRISTIG: "warnung", FAELLIG: "fehler", ERNEUERT: "akzent" };
