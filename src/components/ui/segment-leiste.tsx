"use client";

import Link from "next/link";
import { useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useLeistenRand } from "./leisten-rand";

export interface Segment {
  id: string;
  href: string;
  inhalt: ReactNode;
}

/**
 * Leiste aus Segmenten, die zu anderen Seiten führen (Bereiche eines Menüpunkts, Kopfzeile je Wohnung) – anders als die unterstrichenen
 * Reiter einer Seite. Am Handy waagerecht wischbar, das markierte Segment rückt ins Bild, die Seite selbst scrollt nicht.
 */
export function SegmentLeiste({
  name,
  segmente,
  aktiv,
  aktivIstSeite = true,
  dicht = false,
  className,
  testId,
}: {
  name: string;
  segmente: Segment[];
  aktiv: string | null;
  /** false: Das markierte Segment ist nur der Bereich, zu dem die offene Seite gehört */
  aktivIstSeite?: boolean;
  /** Am Handy enger und auf die ganze Breite verteilt, damit vier Segmente ohne Wischen passen */
  dicht?: boolean;
  className?: string;
  testId?: string;
}) {
  const ref = useRef<HTMLElement>(null);
  const maske = useLeistenRand(ref, aktiv, (el) => el.querySelector<HTMLElement>("[aria-current]"));
  return (
    <nav ref={ref} aria-label={name} className={cn("relative max-w-full overflow-x-auto [scrollbar-width:thin]", className)} style={{ maskImage: maske }} data-testid={testId}>
      <ul className={cn("inline-flex gap-1 rounded-xl border border-rand bg-flaeche-2 p-1", dicht && "max-sm:min-w-full max-sm:gap-0 max-sm:p-0.5")}>
        {segmente.map((s) => (
          <li key={s.id} className={cn("shrink-0", dicht && "max-sm:grow")}>
            <Link
              href={s.href}
              aria-current={s.id === aktiv ? (aktivIstSeite ? "page" : "true") : undefined}
              className={cn(
                "flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-akzent",
                dicht && "max-sm:justify-center max-sm:gap-1 max-sm:px-1",
                s.id === aktiv ? "bg-flaeche text-text shadow-karte ring-1 ring-rand" : "text-gedaempft hover:bg-flaeche/60 hover:text-text",
              )}
            >
              {s.inhalt}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
