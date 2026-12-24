// Jahresmappe, Sicht „steuerlich“ (Paket „steuer“): gerechnete Zeilen ohne Beleg – die Abschreibung des Jahres je
// Reihe und die Teile verteilter Erhaltungsaufwendungen aus Vorjahren (§ 82b EStDV). Reine Funktion; die Rechnung
// steht in `src/lib/steuer/abschreibung.ts` und `verteilung.ts` (eine Stelle mit dem Steuer-Report).
//
// Regeln:
// 1. Beträge voll wie alle Einträge der Mappe (keine Kürzung bei Selbstnutzung; das macht der Steuer-Report).
// 2. Nur Zeilen mit Betrag > 0 im Jahr; Teil 1 einer Verteilung steht als Buchung im Jahr der Zahlung (dort mit
//    Vermerk), hier nur die Teile späterer Jahre.
// 3. Die Zeilen zählen nicht in die Summen der Mappe (die gelten Buchungen); sie tragen den Vermerk „gerechnet, ohne
//    Beleg“. Beispiel: Reihe 150.000,00 € zu 2 % ab 01.04.2024 → Mappe 2025: „AfA Kauf“ 3.000,00 €.

import { afaImJahr, afaText, istBeweglich, type Abschreibungsreihe } from "@/lib/steuer/abschreibung";
import { verteilungImJahr } from "@/lib/steuer/verteilung";
import { verteilungText } from "@/lib/steuer/zusatz";
import { jahrVon } from "./jahr";
import type { MappenOrt } from "./typen";

export interface GerechneteZeile {
  id: string;
  art: "afa" | "afaBeweglich" | "verteilt";
  titel: string;
  ort: MappenOrt;
  cent: number;
  vermerk: string;
}

export interface RohReihe extends Abschreibungsreihe {
  ort: MappenOrt;
}

export interface RohVerteilt {
  id: string;
  betragCent: number;
  datum: Date;
  verteilungJahre: number;
  restAnsetzenJahr: number | null;
  beschreibung: string | null;
  ort: MappenOrt;
}

export const VERMERK_GERECHNET = "gerechnet, ohne Beleg";

export function gerechneteZeilen(jahr: number, reihen: readonly RohReihe[], verteilte: readonly RohVerteilt[]): GerechneteZeile[] {
  const zeilen: GerechneteZeile[] = [];
  for (const r of reihen) {
    const a = afaImJahr(r, jahr);
    if (!a || a.cent <= 0) continue;
    zeilen.push({ id: `afa:${r.id}`, art: istBeweglich(r) ? "afaBeweglich" : "afa", titel: `AfA ${r.bezeichnung}`, ort: r.ort, cent: a.cent, vermerk: `${VERMERK_GERECHNET}: ${afaText(r, a)}` });
  }
  for (const b of verteilte) {
    const zahlJahr = jahrVon(b.datum);
    if (zahlJahr >= jahr) continue;
    const t = verteilungImJahr({ betragCent: b.betragCent, zahlJahr, jahre: b.verteilungJahre, restAnsetzenJahr: b.restAnsetzenJahr }, jahr);
    if (!t || t.cent <= 0) continue;
    zeilen.push({
      id: `verteilt:${b.id}`,
      art: "verteilt",
      titel: `${b.beschreibung ?? "Instandhaltung"} (${t.rest ? "Rest" : `Teil ${t.nummer}/${t.jahre}`} aus ${zahlJahr})`,
      ort: b.ort,
      cent: t.cent,
      vermerk: `${VERMERK_GERECHNET}: ${verteilungText(b.betragCent, t, zahlJahr)}; Beleg bei der Buchung ${zahlJahr}`,
    });
  }
  return zeilen;
}
