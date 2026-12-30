import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Karte({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("karte rounded-xl border border-rand bg-flaeche shadow-karte", className)} {...rest} />;
}

export function KarteKopf({
  titel,
  beschreibung,
  aktionen,
  className,
}: {
  titel: ReactNode;
  beschreibung?: ReactNode;
  aktionen?: ReactNode;
  className?: string;
}) {
  return (
    // Umbrechen statt überdecken: Passen Titel (mindestens 8rem) und Knöpfe nicht nebeneinander, rutschen die Knöpfe
    // unter den Titel (Paket „schnell“: „Vergleichsmiete eintragen“ lag bei schmalen Karten über der Überschrift).
    <div className={cn("karte-kopf flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b border-rand px-5 py-4", className)}>
      <div className="min-w-0 flex-[1_1_8rem]">
        <h2 className="text-base font-semibold tracking-tight">{titel}</h2>
        {beschreibung && <p className="lesebreite mt-0.5 text-sm text-gedaempft">{beschreibung}</p>}
      </div>
      {aktionen && <div className="flex shrink-0 items-center gap-2">{aktionen}</div>}
    </div>
  );
}

export function KarteInhalt({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("px-5 py-4", className)} {...rest} />;
}
