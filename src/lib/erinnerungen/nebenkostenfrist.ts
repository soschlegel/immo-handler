// Abrechnungsfrist der Nebenkostenabrechnung für Erinnerungen (Paket „erinnerungen“). Paket „steuer“: Die Regel
// steht jetzt an einer Stelle in `src/lib/nebenkosten/` (Frist: `abrechnungsFrist` in ergebnis.ts, offene Frist je
// Mietverhältnis: fristen.ts); der Anlass `src/server/erinnerungen/anlaesse/nebenkostenfrist.ts` nutzt sie. Diese
// Datei bleibt als schmale Hülle für das Kalenderjahr (Stufe zum Stichtag, „braucht eine Abrechnung“).
//
// Frist: „spätestens bis zum Ablauf des zwölften Monats nach Ende des Abrechnungszeitraums“ (§ 556 Abs. 3 Satz 2
// BGB), nachgelesen am 22.12.2026 unter https://www.gesetze-im-internet.de/bgb/__556.html. Erinnert wird 90, 30 und
// 7 Tage vorher (`nebenkostenStufe`).
// Beispiel: Stichtag 22.12.2026 → J = 2025, Frist 31.12.2026, 9 Tage → Stufe 30 (ab 24.12. Stufe 7).

import { kalenderjahr, vorauszahlungenVorschlag } from "@/lib/abrechnung";
import type { Stufe } from "@/lib/mietkonto/stufen";
import { abrechnungsFrist as fristNachZeitraum } from "@/lib/nebenkosten/ergebnis";
import { nebenkostenStufe, tageBis } from "./regeln";

export interface AbrechnungsFrist {
  jahr: number;
  frist: Date;
  stufe: 90 | 30 | 7 | null;
}

/** Frist für das Kalenderjahr vor dem Stichtag (Abrechnungszeitraum = Kalenderjahr). */
export function abrechnungsFrist(heute: Date): AbrechnungsFrist {
  const jahr = heute.getUTCFullYear() - 1;
  const { frist } = fristNachZeitraum(kalenderjahr(jahr).bis, heute);
  return { jahr, frist, stufe: nebenkostenStufe(tageBis(frist, heute)) };
}

/** Schuldete das Mietverhältnis in `jahr` eine Vorauszahlung (Soll > 0, Regel der Nebenkostenabrechnung)? */
export function brauchtAbrechnung(mv: { beginn: Date; ende: Date | null; stufen: readonly Stufe[] }, jahr: number): boolean {
  return vorauszahlungenVorschlag({ beginn: mv.beginn, ende: mv.ende, nebenkostenVorauszahlungCent: null, mietstufen: mv.stufen }, kalenderjahr(jahr)) > 0;
}
