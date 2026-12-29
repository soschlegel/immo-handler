"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useRef } from "react";
import { usePersoenlich } from "@/components/ansicht/persoenlich";
import { useLeistenRand } from "@/components/ui/leisten-rand";
import { cn } from "@/lib/cn";
import { reiterleisteFuer, type Reiterleiste as ReiterleisteDaten } from "./navigation";

/**
 * Reiter eines Menüpunkts über der Seite (Paket „navigation“): wechselt zwischen den bestehenden Adressen der
 * zusammengefassten Seiten (z. B. Wohnobjekte | Einheiten). Nur auf der Seite eines Reiters selbst, nicht auf
 * Unterseiten. Am Handy scrollt die Leiste waagerecht, ohne die Seite zu verbreitern.
 */
export function Reiterleiste({ eingang }: { eingang: number | null }) {
  const pfad = usePathname();
  const suche = useSearchParams();
  const { ansicht } = usePersoenlich();
  const leiste = reiterleisteFuer(pfad, suche, { eingang: eingang !== null }, ansicht);
  // Je Menüpunkt eine eigene Leiste: Gemessen und gerückt wird beim Erscheinen.
  return leiste && <Leiste key={leiste.punkt.id} leiste={leiste} eingang={eingang} />;
}

/** Am Handy rückt der offene Reiter ins Bild (Paket „wegweiser“), wie in den übrigen Leisten. */
function Leiste({ leiste, eingang }: { leiste: ReiterleisteDaten; eingang: number | null }) {
  const ref = useRef<HTMLElement>(null);
  const maske = useLeistenRand(ref, leiste.aktiv, (el) => el.querySelector<HTMLElement>('[aria-current="page"]'));
  return (
    <nav ref={ref} aria-label={`Bereich ${leiste.punkt.titel}`} className="relative -mt-2 mb-5 max-w-full overflow-x-auto [scrollbar-width:thin] lg:-mt-4" style={{ maskImage: maske }} data-testid="reiterleiste">
      <ul className="inline-flex gap-1 rounded-xl border border-rand bg-flaeche-2 p-1">
        {leiste.reiter.map((r) => {
          const aktiv = r.id === leiste.aktiv;
          return (
            <li key={r.id} className="shrink-0">
              <Link
                href={r.href}
                aria-current={aktiv ? "page" : undefined}
                className={cn(
                  "flex min-h-9 items-center gap-2 rounded-lg px-3 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-akzent",
                  aktiv ? "bg-flaeche text-text shadow-karte ring-1 ring-rand" : "text-gedaempft hover:bg-flaeche/60 hover:text-text",
                )}
              >
                {r.titel}
                {r.zaehler === "eingang" && !!eingang && (
                  <span className="min-w-5 rounded-full bg-akzent px-1.5 text-center text-xs leading-5 font-semibold text-akzent-text" aria-label={`${eingang} Einträge`}>
                    {eingang}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
