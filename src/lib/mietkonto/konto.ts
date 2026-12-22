// Mietkonto in einem Schritt (Paket „mietkonto“): Forderungen erzeugen (`forderungen.ts`) und verrechnen
// (`verrechnung.ts`). Reine Funktion; die Regeln stehen in den beiden Dateiköpfen.

import { erzeugeForderungen, kontoBeginn, type KontoGrundlage } from "./forderungen";
import { verrechne, type Kontostand, type Zahlung } from "./verrechnung";

export function berechneKonto(g: KontoGrundlage, zahlungen: readonly Zahlung[], p: { stichtag: Date; schonfristTage: number }): Kontostand & { kontoAb: Date } {
  const { forderungen, gutschriften } = erzeugeForderungen(g, p.stichtag);
  const ab = kontoBeginn(g);
  // Ohne „Konto geführt ab“ zählen alle Zahlungen, auch eine erste Miete vor dem Einzug.
  return { ...verrechne(forderungen, gutschriften, zahlungen, { ...p, zahlungenAb: g.kontoAb ? ab : undefined }), kontoAb: ab };
}
