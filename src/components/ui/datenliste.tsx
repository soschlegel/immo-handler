import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";

interface Eintrag {
  titel: string;
  wert: ReactNode;
  breit?: boolean;
  /** Längerer Freitext (z. B. Notiz): steht getrennt unter der Liste, eingeklappt mit einer Zeile Vorschau. */
  aufklappbar?: boolean;
}

function leer(wert: ReactNode): boolean {
  return wert === null || wert === undefined || wert === "" || wert === false;
}

/**
 * Beschriftete Werte nebeneinander, je nach Breite der Karte (am Handy untereinander). Leere Werte erscheinen als „–“. Einträge mit
 * `aufklappbar` stehen darunter als eigener Block zum Aufklappen (`<details>`, geht ohne JavaScript); sind sie leer,
 * entfallen sie.
 */
export function Datenliste({ eintraege, className }: { eintraege: Eintrag[]; className?: string }) {
  const liste = eintraege.filter((e) => !e.aufklappbar);
  const texte = eintraege.filter((e) => e.aufklappbar && !leer(e.wert));
  return (
    <>
      <dl className={cn("grid gap-x-6 gap-y-4 text-sm sm:grid-cols-[repeat(auto-fill,minmax(min(100%,8.5rem),1fr))]", className)}>
        {liste.map(({ titel, wert, breit }) => (
          <div key={titel} className={cn("min-w-0", breit && "col-span-full")}>
            <dt className="text-xs font-medium text-gedaempft">{titel}</dt>
            <dd className="lesebreite mt-0.5 hyphens-auto break-words whitespace-pre-line">{leer(wert) ? <span className="text-gedaempft">–</span> : wert}</dd>
          </div>
        ))}
      </dl>
      {texte.map(({ titel, wert }) => (
        <details key={titel} className="group mt-4 border-t border-rand pt-3 text-sm">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded [&::-webkit-details-marker]:hidden">
            <ChevronRight aria-hidden className="size-4 shrink-0 text-gedaempft transition-transform group-open:rotate-90" />
            <span className="shrink-0 text-xs font-medium text-gedaempft">{titel}</span>
            <span className="line-clamp-1 min-w-0 flex-1 break-words text-gedaempft group-open:hidden">{wert}</span>
          </summary>
          <div className="lesebreite mt-2 break-words whitespace-pre-line">{wert}</div>
        </details>
      ))}
    </>
  );
}
