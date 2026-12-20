"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface Reiter {
  id: string;
  titel: ReactNode;
  inhalt: ReactNode;
}

/** Verlauf an den Rändern der Reiterleiste, wenn dort weitere Reiter verborgen sind (schmale Bildschirme). */
export function randMaske(links: boolean, rechts: boolean): string | undefined {
  if (!links && !rechts) return undefined;
  return `linear-gradient(to right, ${links ? "transparent, black 2.5rem" : "black"}, ${rechts ? "black calc(100% - 2.5rem), transparent" : "black"})`;
}

/** Reiter nach WAI-ARIA (Pfeiltasten, Pos1/Ende). Passt die Leiste nicht, lässt sie sich waagerecht scrollen; ein
 * Verlauf am Rand zeigt, dass dort weitere Reiter liegen, und der aktive Reiter wird ins Bild gescrollt. */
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
  const leiste = useRef<HTMLDivElement>(null);
  const [rand, setRand] = useState({ links: false, rechts: false });

  useEffect(() => {
    const el = leiste.current;
    if (!el) return;
    const messen = () =>
      setRand({ links: el.scrollLeft > 2, rechts: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 });
    messen();
    el.addEventListener("scroll", messen, { passive: true });
    const beobachter = new ResizeObserver(messen);
    beobachter.observe(el);
    return () => {
      el.removeEventListener("scroll", messen);
      beobachter.disconnect();
    };
  }, []);

  // Nur die Ids als Abhängigkeit: Das Messen am Rand rendert neu, das darf das Scrollen nicht zurücksetzen.
  const idListe = reiter.map((r) => r.id).join("|");
  // Aktiven Reiter in der Leiste sichtbar machen (nur waagerecht, die Seite scrollt nicht mit).
  useEffect(() => {
    const el = leiste.current;
    const knopf = knoepfe.current[idListe.split("|").indexOf(aktiv ?? "")];
    if (!el || !knopf) return;
    const links = knopf.offsetLeft; // Leiste ist „relative“, also Bezugspunkt
    if (links < el.scrollLeft + 24) el.scrollLeft = Math.max(0, links - 24);
    else if (links + knopf.offsetWidth > el.scrollLeft + el.clientWidth - 24) el.scrollLeft = links + knopf.offsetWidth - el.clientWidth + 24;
  }, [aktiv, idListe]);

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
      <div
        ref={leiste}
        role="tablist"
        className="relative flex gap-1 overflow-x-auto border-b border-rand [scrollbar-width:thin]"
        style={{ maskImage: randMaske(rand.links, rand.rechts) }}
      >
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
