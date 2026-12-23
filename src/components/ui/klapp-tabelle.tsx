"use client";

import { ChevronDown } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { cn } from "@/lib/cn";
import { klappText } from "@/lib/kurzliste";
import { Button } from "./button";

/**
 * Tabelle, deren weitere Zeilen an Ort und Stelle aufklappen. Die weiteren Zeilen stehen in einem eigenen
 * `TabellenRumpf` (Klasse `WEITERE_ZEILEN`, tabelle.tsx) derselben Tabelle, damit die Spalten gleich bleiben; der Knopf steht darunter.
 * Die Browsersuche findet Eingeklapptes nicht: `hidden="until-found"` beruht auf `content-visibility`, und das wirkt nicht
 * auf Tabellenzeilen. Gedruckt wird immer alles.
 */
export function KlappTabelle({ children, rumpfId, weitere }: { children: ReactNode; rumpfId: string; weitere: number }) {
  const [offen, setOffen] = useState(false);
  const knopf = useRef<HTMLDivElement>(null);
  return (
    <div className="group/klapp" data-offen={offen ? "ja" : "nein"}>
      {children}
      <div ref={knopf} className="mt-2 print:hidden">
        <Button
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
