// Selbstnutzung je Ort und Jahr: gezählter Teil eines Ausgabe-Betrags (Regeln 4 und 6 in `src/lib/steuer-report.ts`). Reine
// Funktion; aus dem Steuer-Report herausgelöst (Paket „auswertungen“), damit Report und Auswertungen dieselbe Rechnung nutzen.
//
// Regeln:
// 1. An einer Einheit zählt der Betrag taggenau für die Tage des Jahres ohne Selbstnutzung.
// 2. Am Wohnobjekt mit genau einer Einheit gilt der Anteil dieser Einheit; bei mehreren Einheiten zählt der Betrag voll und
//    entfällt nur, wenn alle Einheiten das ganze Jahr selbst genutzt sind.

import { euroText } from "@/lib/geld";
import { anteiligCent, jahresAnteil, type JahresAnteil } from "@/lib/nutzung";
import type { Zeitraum } from "@/lib/zeitraum";
import type { Anteilig, Ort } from "./zusatz";

export interface EinheitMitNutzung {
  id: string;
  wohnobjektId?: string;
  selbstnutzungen?: Zeitraum[];
}

export interface SelbstAnteile<W extends EinheitMitNutzung> {
  /** Tage je Einheit */
  anteilJe: Map<string, JahresAnteil>;
  /** Regel 2: Wohnobjekt → seine einzige Einheit */
  einzigeEinheit: Map<string, W>;
  /** Wohnobjekte mit mehreren Einheiten, von denen eine im Jahr selbst genutzt wurde */
  objektMitSelbst: Set<string>;
  /** Einheit, deren Anteil an diesem Ort gilt: die eigene bzw. die einzige des Objekts */
  einheitVon: (ort: Ort) => string | null;
  anteilig: Anteilig;
}

export function selbstAnteile<W extends EinheitMitNutzung>(wohnungen: readonly W[], objekte: readonly { id: string }[], jahr: number): SelbstAnteile<W> {
  const anteilJe = new Map<string, JahresAnteil>();
  const jeObjekt = new Map<string, W[]>();
  for (const w of wohnungen) {
    anteilJe.set(w.id, jahresAnteil(w.selbstnutzungen ?? [], jahr));
    if (w.wohnobjektId) jeObjekt.set(w.wohnobjektId, [...(jeObjekt.get(w.wohnobjektId) ?? []), w]);
  }
  const objektGanzSelbst = new Set<string>();
  const objektMitSelbst = new Set<string>();
  const einzigeEinheit = new Map<string, W>();
  for (const o of objekte) {
    const einheiten = jeObjekt.get(o.id) ?? [];
    if (einheiten.length === 1) {
      einzigeEinheit.set(o.id, einheiten[0]);
      continue;
    }
    const anteile = einheiten.map((w) => anteilJe.get(w.id) as JahresAnteil);
    if (anteile.some((a) => a.selbstTage > 0)) objektMitSelbst.add(o.id);
    if (anteile.length > 0 && anteile.every((a) => a.tage === 0)) objektGanzSelbst.add(o.id);
  }
  const einheitVon = (ort: Ort): string | null => ort.wohnungId ?? (ort.wohnobjektId ? (einzigeEinheit.get(ort.wohnobjektId)?.id ?? null) : null);
  const anteilig: Anteilig = (voll, ort) => {
    const einheit = einheitVon(ort);
    if (einheit) {
      const a = anteilJe.get(einheit);
      if (!a || a.selbstTage === 0) return { cent: voll, text: null };
      const cent = anteiligCent(voll, a);
      return { cent, text: `anteilig ${a.tage}/${a.jahrestage} Tage ohne Selbstnutzung = ${euroText(cent)}` };
    }
    return ort.wohnobjektId && objektGanzSelbst.has(ort.wohnobjektId) ? { cent: 0, text: "alle Einheiten selbst genutzt" } : { cent: voll, text: null };
  };
  return { anteilJe, einzigeEinheit, objektMitSelbst, einheitVon, anteilig };
}
