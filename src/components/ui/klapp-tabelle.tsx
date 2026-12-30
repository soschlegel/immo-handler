"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { cn } from "@/lib/cn";
import { klappText } from "@/lib/kurzliste";
import { ZEIGE_ZIEL } from "@/lib/ziel";
import { Button } from "./button";
import { NACHHOLEN } from "./nachholen";

/**
 * Tabelle, deren weitere Zeilen an Ort und Stelle aufklappen. Die weiteren Zeilen stehen in einem eigenen
 * `TabellenRumpf` (Klasse `WEITERE_ZEILEN`, tabelle.tsx) derselben Tabelle, damit die Spalten gleich bleiben; der Knopf steht darunter.
 * Die Browsersuche findet Eingeklapptes nicht: `hidden="until-found"` beruht auf `content-visibility`, und das wirkt nicht
 * auf Tabellenzeilen. Gedruckt wird immer alles.
 */
export function KlappTabelle({ children, rumpfId, weitere }: { children: ReactNode; rumpfId: string; weitere: number }) {
  const [offen, setOffen] = useState(false);
  const knopf = useRef<HTMLDivElement>(null);
  const huelle = useRef<HTMLDivElement>(null);
  // Ein Sprung (`#aufgabe-<id>`) auf eine eingeklappte Zeile klappt die Tabelle auf (`ZielMarkierung`).
  useEffect(() => {
    const el = huelle.current;
    const zeigen = () => setOffen(true);
    el?.addEventListener(ZEIGE_ZIEL, zeigen);
    return () => el?.removeEventListener(ZEIGE_ZIEL, zeigen);
  }, []);
  return (
    <div ref={huelle} className="group/klapp" data-offen={offen ? "ja" : "nein"}>
      {children}
      <div ref={knopf} className="mt-2 print:hidden">
        <Button
          {...NACHHOLEN}
          variante="geist"
          groesse="klein"
          aria-expanded={offen}
          aria-controls={rumpfId}
          onClick={() => {
            flushSync(() => setOffen((o) => !o));
            // Nach dem Zuklappen liegt der Knopf sonst weit über dem Bildschirm.
            if (offen) knopf.current?.scrollIntoView({ block: "nearest" });
          }}
        >
          <ChevronDown className={cn("transition-transform", offen && "rotate-180")} aria-hidden />
          {klappText(weitere, offen)}
        </Button>
      </div>
    </div>
  );
}
