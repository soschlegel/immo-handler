"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useRef, useState } from "react";
import { useLeistenRand } from "@/components/ui/leisten-rand";
import { reiterKlassen } from "@/components/ui/reiter-stil";
import { NACHHOLEN } from "@/components/ui/nachholen";
import { cn } from "@/lib/cn";
import { aktiverBereich, type BereichId } from "@/lib/einstellungen/bereiche";

/**
 * Einstellungs-Bereiche als Links (jeder Bereich hat eine eigene Adresse). Am Rechner Reiter wie `Reiter`; am Handy (Paket „verdichten“)
 * ein Knopf mit dem offenen Bereich, der alle neun untereinander zeigt, statt einer Leiste über zweieinhalb Bildschirmbreiten.
 */
export function BereichsReiter({ bereiche }: { bereiche: { id: BereichId; titel: string; href: string }[] }) {
  const pfad = usePathname();
  const aktiv = aktiverBereich(pfad);
  const leiste = useRef<HTMLUListElement>(null);
  const maske = useLeistenRand(leiste, aktiv, (el) => el.querySelector<HTMLElement>('[aria-current="page"]'));
  const liste = useId();
  // Offen nur auf der Seite, auf der geöffnet wurde: Nach der Wahl ist die Liste wieder zu.
  const [offenAuf, setOffenAuf] = useState<string | null>(null);
  const offen = offenAuf === pfad;

  return (
    <nav aria-label="Bereiche der Einstellungen" className="mb-4 sm:mb-8">
      <button
        {...NACHHOLEN}
        type="button"
        aria-expanded={offen}
        aria-controls={liste}
        onClick={() => setOffenAuf(offen ? null : pfad)}
        className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-rand bg-flaeche px-3 text-sm font-medium shadow-karte hover:border-rand-stark sm:hidden"
      >
        <span className="font-normal text-gedaempft">Bereich</span>
        {bereiche.find((b) => b.id === aktiv)?.titel ?? "wählen"}
        <ChevronDown className={cn("ml-auto size-4 text-gedaempft transition-transform motion-reduce:transition-none", offen && "rotate-180")} aria-hidden />
      </button>
      <ul
        ref={leiste}
        id={liste}
        className={cn(
          "relative gap-1 max-sm:mt-2 max-sm:flex-col max-sm:rounded-xl max-sm:border max-sm:border-rand max-sm:bg-flaeche max-sm:p-1.5 max-sm:shadow-karte sm:flex sm:overflow-x-auto sm:border-b sm:border-rand sm:[scrollbar-width:thin]",
          offen ? "flex" : "hidden",
        )}
        style={{ maskImage: maske }}
      >
        {bereiche.map((b) => {
          const istAktiv = b.id === aktiv;
          return (
            <li key={b.id} className="sm:contents">
              <Link
                href={b.href}
                aria-current={istAktiv ? "page" : undefined}
                className={cn(reiterKlassen(istAktiv), "max-sm:mb-0 max-sm:flex max-sm:rounded-lg max-sm:border-b-0", istAktiv && "max-sm:bg-akzent-weich max-sm:text-akzent-weich-text")}
              >
                {b.titel}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
