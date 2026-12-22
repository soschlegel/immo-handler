"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { useLeistenRand } from "@/components/ui/leisten-rand";
import { reiterKlassen } from "@/components/ui/reiter-stil";
import { aktiverBereich, type BereichId } from "@/lib/einstellungen/bereiche";

/**
 * Reiter der Einstellungs-Bereiche als Links (jeder Bereich hat eine eigene Adresse). Aussehen wie `Reiter`; auf
 * schmalen Bildschirmen waagerecht scrollbar mit Verlauf am Rand, der aktive Reiter wird ins Bild gescrollt.
 */
export function BereichsReiter({ bereiche }: { bereiche: { id: BereichId; titel: string; href: string }[] }) {
  const aktiv = aktiverBereich(usePathname());
  const leiste = useRef<HTMLDivElement>(null);
  const maske = useLeistenRand(leiste, aktiv, (el) => el.querySelector<HTMLElement>('[aria-current="page"]'));

  return (
    <nav aria-label="Bereiche der Einstellungen" className="mb-8">
      <div
        ref={leiste}
        className="relative flex gap-1 overflow-x-auto border-b border-rand [scrollbar-width:thin]"
        style={{ maskImage: maske }}
      >
        {bereiche.map((b) => {
          const istAktiv = b.id === aktiv;
          return (
            <Link
              key={b.id}
              href={b.href}
              aria-current={istAktiv ? "page" : undefined}
              className={reiterKlassen(istAktiv)}
            >
              {b.titel}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
