"use client";

// Filter einer Liste (Pakete „schnell“, „optik“, „verdichten“): schmal ein Knopf „Filter (2 aktiv)“, der alle Filter öffnet, darunter die
// aktiven als Marken zum Entfernen; breit stehen sie offen. Es zählt die Breite der Leiste, nicht des Fensters (ab 44 rem offen); neben
// dem Detailfeld klappt sie ein. Das Raster der Felder darin richtet sich ebenso nach dem Container (`@2xl:`, `@4xl:`).
// Die Filter selbst (Formular, Anwenden, Suchparameter) bleiben gleich.

import { ChevronDown, ListFilter, X } from "lucide-react";
import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { FilterMarke } from "@/lib/filter-marken";
import { Karte } from "./karte";
import { NACHHOLEN } from "./nachholen";

export function FilterKlappe({
  marken,
  vorweg,
  children,
  className,
}: {
  /** gesetzte Filter (`filterMarken`); ihre Zahl steht am Knopf */
  marken: FilterMarke[];
  /** weitere Filter, die für sich wirken (Schalter „Kaufkandidaten“, Eigentümer); breit stehen sie über der Karte */
  vorweg?: ReactNode;
  /** Formular mit den Feldern */
  children?: ReactNode;
  className?: string;
}) {
  const [offen, setOffen] = useState(false);
  const inhalt = useId();
  return (
    <div className={cn("@container mb-3 sm:mb-4", className)} data-filterleiste>
      {marken.length > 0 && <div data-druck-text={`Filter: ${marken.map((m) => m.text).join(" · ")}`} />}
      <button
        {...NACHHOLEN}
        type="button"
        aria-expanded={offen}
        aria-controls={inhalt}
        onClick={() => setOffen((o) => !o)}
        className="flex min-h-10 w-full items-center gap-2 rounded-lg border border-rand bg-flaeche px-3 text-sm font-medium shadow-karte hover:border-rand-stark @[44rem]:hidden"
      >
        <ListFilter className="size-4 text-gedaempft" aria-hidden />
        {marken.length > 0 ? `Filter (${marken.length} aktiv)` : "Filter"}
        <ChevronDown className={cn("ml-auto size-4 text-gedaempft transition-transform motion-reduce:transition-none", offen && "rotate-180")} aria-hidden />
      </button>
      <div id={inhalt} className={cn(offen ? "mt-3 flex" : "hidden", "flex-col gap-3 @[44rem]:mt-0 @[44rem]:flex @[44rem]:gap-4")}>
        {vorweg}
        {children && (
          <Karte className="p-4">
            <div className="@container">{children}</div>
          </Karte>
        )}
      </div>
      {marken.length > 0 && (
        <ul aria-label="Aktive Filter" className="mt-2 flex flex-wrap gap-2 @[44rem]:hidden">
          {marken.map((m) => (
            <li key={m.text} className="min-w-0 max-w-full">
              <Link
                href={m.href}
                aria-label={`Filter entfernen: ${m.text}`}
                className="inline-flex min-h-10 max-w-full items-center gap-1.5 rounded-full bg-akzent-weich px-3 text-sm font-medium text-akzent-weich-text ring-1 ring-akzent/30 ring-inset"
              >
                <span className="truncate">{m.text}</span>
                <X className="size-4 shrink-0" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
