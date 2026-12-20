import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import type { Sortierung } from "@/lib/listen";
import { KopfZelle } from "./tabelle";

/**
 * Spaltenüberschrift als Link, der die Sortierung umschaltet (Suchparameter, verlinkbar). `href` liefert die
 * Adresse für einen Klick auf diese Spalte; `aria-sort` meldet die aktive Richtung.
 */
export function SortierKopf<S extends string>({
  titel,
  spalte,
  sortierung,
  href,
  rechts,
  className,
}: {
  titel: string;
  spalte: S;
  sortierung: Sortierung<S>;
  href: string;
  rechts?: boolean;
  className?: string;
}) {
  const aktiv = sortierung.spalte === spalte;
  const Icon = !aktiv ? ArrowUpDown : sortierung.richtung === "auf" ? ArrowUp : ArrowDown;
  const naechste = aktiv && sortierung.richtung === "auf" ? "absteigend" : "aufsteigend";
  return (
    <KopfZelle
      rechts={rechts}
      className={className}
      aria-sort={aktiv ? (sortierung.richtung === "auf" ? "ascending" : "descending") : undefined}
    >
      <Link
        href={href}
        scroll={false}
        className={cn(
          "inline-flex items-center gap-1 rounded-sm uppercase hover:text-text focus-visible:outline-2 focus-visible:outline-akzent",
          aktiv && "text-text",
        )}
        aria-label={`${titel}, ${naechste} sortieren`}
      >
        {titel}
        <Icon className={cn("size-3.5 shrink-0", !aktiv && "opacity-50")} aria-hidden />
      </Link>
    </KopfZelle>
  );
}
