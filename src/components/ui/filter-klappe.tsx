"use client";

// Paket „schnell“: Filter vor einer Liste sind in Handybreite eingeklappt („Filter (2 aktiv)“), damit die Ergebnisse
// zuerst kommen; ab mittlerer Breite stehen sie wie bisher offen. Die Filter selbst (Formular, Anwenden) bleiben gleich.

import { ChevronDown, ListFilter } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export function FilterKlappe({ aktiv, children, className }: { aktiv: number; children: ReactNode; className?: string }) {
  const [offen, setOffen] = useState(false);
  const inhalt = useId();
  return (
    <div className={className}>
      <button
        type="button"
        aria-expanded={offen}
        aria-controls={inhalt}
        onClick={() => setOffen((o) => !o)}
        className="flex w-full items-center gap-2 rounded-lg px-1 py-1 text-sm font-medium md:hidden"
      >
        <ListFilter className="size-4 text-gedaempft" aria-hidden />
        {aktiv > 0 ? `Filter (${aktiv} aktiv)` : "Filter"}
        <ChevronDown className={cn("ml-auto size-4 text-gedaempft transition-transform", offen && "rotate-180")} aria-hidden />
      </button>
      <div id={inhalt} className={cn(offen ? "mt-3 block" : "hidden", "md:mt-0 md:block")}>
        {children}
      </div>
    </div>
  );
}
