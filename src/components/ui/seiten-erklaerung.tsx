"use client";

import { Info } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { NACHHOLEN } from "./nachholen";

/**
 * Wozu eine Seite da ist (Paket „verdichten“): am Rechner steht der Satz unter dem Titel, am Handy öffnet ihn ein kleiner Knopf neben dem
 * Titel, damit die Liste früher beginnt. Angaben zum Eintrag selbst (Anschrift, Zeitraum) sind keine Erklärung und bleiben sichtbar.
 */
export function SeitenErklaerung({ children }: { children: ReactNode }) {
  const [offen, setOffen] = useState(false);
  const id = useId();
  return (
    <>
      <button
        {...NACHHOLEN}
        type="button"
        aria-label="Erklärung zur Seite"
        aria-expanded={offen}
        aria-controls={id}
        onClick={() => setOffen((o) => !o)}
        className="order-2 -my-1 -ml-1 mr-auto flex size-10 shrink-0 items-center justify-center rounded-lg text-gedaempft hover:bg-flaeche-2 hover:text-text sm:hidden"
      >
        <Info className="size-5" aria-hidden />
      </button>
      <p id={id} className={cn("order-4 max-w-2xl basis-full text-sm text-gedaempft sm:mt-1.5 sm:block", !offen && "hidden print:block")}>
        {children}
      </p>
    </>
  );
}
