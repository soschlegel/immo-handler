// Abschnitt eines Reiters an Einheit, Wohnobjekt und Mietverhältnis (Pakete „navigation“, „objektseite“): Anker für Verweise und frühere
// Adressen (`?reiter=emails` → `?reiter=dokumente#emails`), Abstand zur festen Kopfzeile am Handy, optional mit Überschrift.

import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Abschnitt({ id, titel, className, children }: { id: string; titel?: string; className?: string; children: ReactNode }) {
  return (
    <section id={id} data-ziel aria-labelledby={titel ? `${id}-titel` : undefined} className={cn("min-w-0 scroll-mt-20", className)}>
      {titel && (
        <h2 id={`${id}-titel`} className="mb-3 text-base font-semibold tracking-tight">
          {titel}
        </h2>
      )}
      {children}
    </section>
  );
}
