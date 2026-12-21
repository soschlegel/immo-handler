// Bausteine der Ergebnisgruppen des Kaufrechners (Gruppe mit „So gerechnet: …“, Zeile Name → Wert).

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Gruppe({ titel, annahme, children, className }: { titel: string; annahme?: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-xl border border-rand bg-flaeche p-4 shadow-karte", className)} aria-label={titel}>
      <h3 className="mb-3 text-sm font-semibold tracking-tight">{titel}</h3>
      <dl className="flex flex-col divide-y divide-rand text-sm">{children}</dl>
      {annahme && <p className="mt-3 text-xs text-gedaempft">So gerechnet: {annahme}</p>}
    </section>
  );
}

export function Wert({ name, wert, stark, ton, erklaerung }: { name: ReactNode; wert: ReactNode; stark?: boolean; ton?: "gut" | "schlecht"; erklaerung?: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-1.5">
      <dt className="text-gedaempft">
        {name}
        {erklaerung && <span className="block text-xs">{erklaerung}</span>}
      </dt>
      <dd className={cn("ml-auto text-right tabular-nums", stark && "text-base font-semibold", ton === "gut" && "text-erfolg", ton === "schlecht" && "text-fehler")}>{wert}</dd>
    </div>
  );
}
