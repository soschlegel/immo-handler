"use client";

import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface Reiter {
  id: string;
  titel: ReactNode;
  inhalt: ReactNode;
}

/** Reiter nach WAI-ARIA (Pfeiltasten, Pos1/Ende). */
export function Reiter({
  reiter,
  start,
  className,
}: {
  reiter: Reiter[];
  start?: string;
  className?: string;
}) {
  const [aktiv, setAktiv] = useState(start ?? reiter[0]?.id);
  const basis = useId();
  const knoepfe = useRef<(HTMLButtonElement | null)[]>([]);

  function taste(e: KeyboardEvent, index: number) {
    const ziele: Record<string, number> = {
      ArrowRight: (index + 1) % reiter.length,
      ArrowLeft: (index - 1 + reiter.length) % reiter.length,
      Home: 0,
      End: reiter.length - 1,
    };
    const ziel = ziele[e.key];
    if (ziel === undefined) return;
    e.preventDefault();
    setAktiv(reiter[ziel].id);
    knoepfe.current[ziel]?.focus();
  }

  return (
    <div className={className}>
      <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-rand">
        {reiter.map((r, i) => {
          const istAktiv = r.id === aktiv;
          return (
            <button
              key={r.id}
              ref={(el) => {
                knoepfe.current[i] = el;
              }}
              id={`${basis}-reiter-${r.id}`}
              role="tab"
              type="button"
              aria-selected={istAktiv}
              aria-controls={`${basis}-inhalt-${r.id}`}
              tabIndex={istAktiv ? 0 : -1}
              onClick={() => setAktiv(r.id)}
              onKeyDown={(e) => taste(e, i)}
              className={cn(
                "-mb-px border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors",
                istAktiv
                  ? "border-akzent text-text"
                  : "border-transparent text-gedaempft hover:border-rand-stark hover:text-text",
              )}
            >
              {r.titel}
            </button>
          );
        })}
      </div>
      {reiter.map((r) => (
        <div
          key={r.id}
          id={`${basis}-inhalt-${r.id}`}
          role="tabpanel"
          aria-labelledby={`${basis}-reiter-${r.id}`}
          hidden={r.id !== aktiv}
          tabIndex={0}
          className="pt-5 focus-visible:outline-none"
        >
          {r.inhalt}
        </div>
      ))}
    </div>
  );
}
