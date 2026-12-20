"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { randMaske } from "@/components/ui/reiter";
import { cn } from "@/lib/cn";
import { aktiverBereich, type BereichId } from "@/lib/einstellungen/bereiche";

/**
 * Reiter der Einstellungs-Bereiche als Links (jeder Bereich hat eine eigene Adresse). Aussehen wie `Reiter`; auf
 * schmalen Bildschirmen waagerecht scrollbar mit Verlauf am Rand, der aktive Reiter wird ins Bild gescrollt.
 */
export function BereichsReiter({ bereiche }: { bereiche: { id: BereichId; titel: string; href: string }[] }) {
  const aktiv = aktiverBereich(usePathname());
  const leiste = useRef<HTMLDivElement>(null);
  const [rand, setRand] = useState({ links: false, rechts: false });

  useEffect(() => {
    const el = leiste.current;
    if (!el) return;
    const messen = () => setRand({ links: el.scrollLeft > 2, rechts: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 });
    messen();
    el.addEventListener("scroll", messen, { passive: true });
    const beobachter = new ResizeObserver(messen);
    beobachter.observe(el);
    return () => {
      el.removeEventListener("scroll", messen);
      beobachter.disconnect();
    };
  }, []);

  useEffect(() => {
    const el = leiste.current;
    const link = el?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!el || !link) return;
    const links = link.offsetLeft;
    if (links < el.scrollLeft + 24) el.scrollLeft = Math.max(0, links - 24);
    else if (links + link.offsetWidth > el.scrollLeft + el.clientWidth - 24) el.scrollLeft = links + link.offsetWidth - el.clientWidth + 24;
  }, [aktiv]);

  return (
    <nav aria-label="Bereiche der Einstellungen" className="mb-8">
      <div
        ref={leiste}
        className="relative flex gap-1 overflow-x-auto border-b border-rand [scrollbar-width:thin]"
        style={{ maskImage: randMaske(rand.links, rand.rechts) }}
      >
        {bereiche.map((b) => {
          const istAktiv = b.id === aktiv;
          return (
            <Link
              key={b.id}
              href={b.href}
              aria-current={istAktiv ? "page" : undefined}
              className={cn(
                "-mb-px border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors",
                istAktiv ? "border-akzent text-text" : "border-transparent text-gedaempft hover:border-rand-stark hover:text-text",
              )}
            >
              {b.titel}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
