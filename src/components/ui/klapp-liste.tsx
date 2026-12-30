"use client";

import { ChevronDown } from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { cn } from "@/lib/cn";
import { Button } from "./button";
import { NACHHOLEN } from "./nachholen";

/**
 * Weitere Einträge einer Liste, die an Ort und Stelle aufklappen (Paket „nacharbeit8“). Die Seiten kommen fertig gerendert
 * vom Server; geblättert wird ohne Seitenwechsel. Für Tabellen gibt es `KlappTabelle`. Gedruckt wird immer alles.
 */
export function KlappListe({ knopf, zusammenfassung, seiten, className }: { knopf: string; zusammenfassung?: string; seiten: ReactNode[]; className?: string }) {
  const [offen, setOffen] = useState(false);
  const [seite, setSeite] = useState(0);
  const id = useId();
  const anfang = useRef<HTMLDivElement>(null);
  if (seiten.length === 0) return null;

  function blaettere(ziel: number) {
    flushSync(() => setSeite(ziel));
    anfang.current?.scrollIntoView({ block: "nearest" });
  }

  return (
    <div className={className}>
      <div ref={anfang} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 scroll-mt-20 px-1 py-1">
        {zusammenfassung && <p className="text-sm text-gedaempft tabular-nums">{zusammenfassung}</p>}
        <div className="print:hidden">
          <Button
            {...NACHHOLEN}
            variante="geist"
            groesse="klein"
            aria-expanded={offen}
            aria-controls={id}
            onClick={() => setOffen((o) => !o)}
          >
            <ChevronDown className={cn("transition-transform", offen && "rotate-180")} aria-hidden />
            {offen ? "Weniger anzeigen" : knopf}
          </Button>
        </div>
      </div>
      <div id={id} className={cn(!offen && "hidden print:block")}>
        {seiten.map((inhalt, i) => (
          <div key={i} className={cn(i !== seite && "hidden print:block")}>
            {inhalt}
          </div>
        ))}
        {seiten.length > 1 && (
          <nav aria-label="Seiten" className="mt-3 flex items-center justify-between gap-3 text-sm print:hidden">
            <Button variante="sekundaer" groesse="klein" disabled={seite === 0} onClick={() => blaettere(seite - 1)}>
              Neuere
            </Button>
            <span className="text-gedaempft">
              Seite {seite + 1} von {seiten.length}
            </span>
            <Button variante="sekundaer" groesse="klein" disabled={seite === seiten.length - 1} onClick={() => blaettere(seite + 1)}>
              Ältere
            </Button>
          </nav>
        )}
      </div>
    </div>
  );
}
