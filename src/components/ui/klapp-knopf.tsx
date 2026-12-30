"use client";

import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";
import type { KlappStand } from "@/lib/kurzliste";
import { Button } from "./button";
import { NACHHOLEN } from "./nachholen";

/**
 * Knopf unter einer gekürzten Liste (Paket „objektseite“). Er klappt weiter auf, solange etwas fehlt, danach wieder zu; es
 * bleibt derselbe Knopf, damit der Fokus nicht verloren geht. `was` nennt die Liste für Vorleseprogramme.
 */
export function KlappKnopf({ stand, schritte, setze, inhaltId, was, laedt = false }: { stand: KlappStand; schritte: number; setze: (schritte: number) => void; inhaltId?: string; was?: string; laedt?: boolean }) {
  const zu = stand.rest === 0;
  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden">
      <Button {...NACHHOLEN} type="button" variante="geist" groesse="klein" aria-expanded={schritte > 0} aria-controls={inhaltId} aria-busy={laedt || undefined} onClick={() => setze(zu ? 0 : schritte + 1)}>
        <ChevronDown className={cn("transition-transform", zu && "rotate-180")} aria-hidden />
        {laedt ? "Wird geladen …" : stand.knopf}
        {was && <span className="sr-only"> ({was})</span>}
      </Button>
      {stand.zuklappen && (
        <Button type="button" variante="geist" groesse="klein" onClick={() => setze(0)}>
          Weniger anzeigen
          {was && <span className="sr-only"> ({was})</span>}
        </Button>
      )}
    </div>
  );
}
