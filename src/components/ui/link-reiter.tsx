"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useId, useRef, useState, useTransition, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { LadeSkelett } from "./lade-skelett";
import { useWaechter } from "@/components/formular/ungespeichert";
import { FORMULAR_PARAM } from "@/lib/formular/adresse";
import { useLeistenRand } from "./leisten-rand";
import { reiterKlassen, zielReiter } from "./reiter-stil";

/**
 * Reiter, deren Inhalt der Server nur für den geöffneten Reiter lädt (`?reiter=` in der Adresse, die Seite rendert
 * nur `children`). Ein Wechsel ersetzt die Adresse ohne Scrollen; bis der neue Inhalt da ist, steht der Reiter schon
 * auf dem Ziel und der Inhalt zeigt einen ruhigen Platzhalter. Pfeiltasten wandern zwischen den Reitern, Eingabe
 * oder Leertaste öffnet (manuelle Auswahl, weil jeder Wechsel lädt). Ohne JavaScript sind es gewöhnliche Links.
 */
export function LinkReiter({
  reiter,
  aktiv,
  param = "reiter",
  vorgabe,
  children,
  className,
}: {
  /** `zahl` steht hinter dem Titel; 0 wird nicht gezeigt (wie `ReiterLeiste`) */
  reiter: { id: string; titel: string; zahl?: number }[];
  aktiv: string;
  param?: string;
  /** Reiter, der ohne Angabe offen ist: Er steht nicht in der Adresse */
  vorgabe?: string;
  /** Inhalt des aktiven Reiters */
  children: ReactNode;
  className?: string;
}) {
  const router = useRouter();
  const waechter = useWaechter();
  const pfad = usePathname();
  const suche = useSearchParams();
  const [laedt, starte] = useTransition();
  const [ziel, setZiel] = useState(aktiv);
  const angezeigt = laedt ? ziel : aktiv;
  const basis = useId();
  const leiste = useRef<HTMLDivElement>(null);
  const links = useRef<(HTMLAnchorElement | null)[]>([]);
  const maske = useLeistenRand(leiste, angezeigt, (el) => el.querySelector<HTMLElement>('[aria-selected="true"]'));

  const href = (id: string) => {
    const p = new URLSearchParams(suche.toString());
    if (id === vorgabe) p.delete(param);
    else p.set(param, id);
    // Seitenzahlen gehören zur Liste des alten Reiters.
    p.delete("seite");
    p.delete(FORMULAR_PARAM);
    return p.size > 0 ? `${pfad}?${p.toString()}` : pfad;
  };

  function oeffne(id: string) {
    if (id === angezeigt && !laedt) return;
    waechter.frage(() => {
      setZiel(id);
      starte(() => router.replace(href(id), { scroll: false }));
    });
  }

  function klick(e: MouseEvent<HTMLAnchorElement>, id: string) {
    // Neuer Tab oder Fenster: dem Browser überlassen.
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    oeffne(id);
  }

  function taste(e: KeyboardEvent<HTMLAnchorElement>, index: number, id: string) {
    if (e.key === " ") {
      e.preventDefault();
      oeffne(id);
      return;
    }
    const z = zielReiter(e.key, index, reiter.length);
    if (z === undefined) return;
    e.preventDefault();
    links.current[z]?.focus();
  }

  return (
    <div className={className}>
      <div
        ref={leiste}
        role="tablist"
        className="relative flex gap-1 overflow-x-auto border-b border-rand [scrollbar-width:thin]"
        style={{ maskImage: maske }}
      >
        {reiter.map((r, i) => {
          const istAktiv = r.id === angezeigt;
          return (
            <a
              key={r.id}
              ref={(el) => {
                links.current[i] = el;
              }}
              href={href(r.id)}
              id={`${basis}-reiter-${r.id}`}
              role="tab"
              aria-selected={istAktiv}
              aria-controls={`${basis}-inhalt`}
              tabIndex={istAktiv ? 0 : -1}
              onClick={(e) => klick(e, r.id)}
              onKeyDown={(e) => taste(e, i, r.id)}
              className={reiterKlassen(istAktiv)}
            >
              {r.titel}
              {r.zahl ? <span className="font-normal text-gedaempft tabular-nums"> {r.zahl}</span> : null}
            </a>
          );
        })}
      </div>
      <div
        id={`${basis}-inhalt`}
        role="tabpanel"
        aria-labelledby={`${basis}-reiter-${angezeigt}`}
        aria-busy={laedt || undefined}
        tabIndex={0}
        className="pt-5 focus-visible:outline-none"
      >
        {laedt ? <LadeSkelett art="reiter" /> : children}
      </div>
    </div>
  );
}
