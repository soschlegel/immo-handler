"use client";

// Vorschläge beim Tippen (Paket „suche“): kurz warten, bis die Eingabe ruht, veraltete Anfragen abbrechen, die alten Vorschläge stehen
// lassen, bis die neuen da sind.

import { useEffect, useState } from "react";
import { MIN_LAENGE } from "@/lib/suche";
import type { Vorschlaege } from "@/server/dienste/schnellsuche";

const RUHE_MS = 160;

export interface VorschlagStand {
  /** Eingabe, zu der `daten` gehören */
  fuer: string;
  daten: Vorschlaege | null;
  fehler: boolean;
}

export function useVorschlaege(eingabe: string): VorschlagStand & { laedt: boolean } {
  const q = eingabe.trim();
  const [stand, setStand] = useState<VorschlagStand>({ fuer: "", daten: null, fehler: false });

  useEffect(() => {
    if (q.length < MIN_LAENGE) return;
    const abbruch = new AbortController();
    const uhr = window.setTimeout(async () => {
      try {
        const antwort = await fetch("/api/suche/vorschlaege", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ q }), signal: abbruch.signal });
        if (!antwort.ok) throw new Error(String(antwort.status));
        const daten = (await antwort.json()) as Vorschlaege;
        if (!abbruch.signal.aborted) setStand({ fuer: q, daten, fehler: false });
      } catch {
        if (!abbruch.signal.aborted) setStand({ fuer: q, daten: null, fehler: true });
      }
    }, RUHE_MS);
    return () => {
      window.clearTimeout(uhr);
      abbruch.abort();
    };
  }, [q]);

  if (q.length < MIN_LAENGE) return { fuer: "", daten: null, fehler: false, laedt: false };
  return { ...stand, laedt: stand.fuer !== q };
}
