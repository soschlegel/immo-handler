"use client";

// Paket „schnell“: Filter vor einer Liste sind in Handybreite eingeklappt („Filter (2 aktiv)“), damit die Ergebnisse
// zuerst kommen; ab mittlerer Breite stehen sie wie bisher offen. Die Filter selbst (Formular, Anwenden) bleiben gleich.
// Paket „optik“: Es zählt die Breite der Leiste, nicht des Fensters (ab 42 rem offen); neben dem Detailfeld klappt sie ein.
// Das Raster der Felder darin richtet sich ebenso nach dem Container (`@2xl:`, `@4xl:`).

import { ChevronDown, ListFilter } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export function FilterKlappe({ aktiv, children, className }: { aktiv: number; children: ReactNode; className?: string }) {
  const [offen, setOffen] = useState(false);
  const inhalt = useId();
  return (
    <div className={cn("@container", className)}>
      <button
        type="button"
        aria-expanded={offen}
        aria-controls={inhalt}
        onClick={() => setOffen((o) => !o)}
        className="flex w-full items-center gap-2 rounded-lg px-1 py-1 text-sm font-medium @2xl:hidden"
      >
        <ListFilter className="size-4 text-gedaempft" aria-hidden />
        {aktiv > 0 ? `Filter (${aktiv} aktiv)` : "Filter"}
        <ChevronDown className={cn("ml-auto size-4 text-gedaempft transition-transform", offen && "rotate-180")} aria-hidden />
      </button>
      <div id={inhalt} className={cn(offen ? "mt-3 block" : "hidden", "@2xl:mt-0 @2xl:block")}>
        {children}
      </div>
    </div>
  );
}
