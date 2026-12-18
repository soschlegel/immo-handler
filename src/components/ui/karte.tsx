import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Karte({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-xl border border-rand bg-flaeche shadow-karte", className)} {...rest} />;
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
    <div className={cn("flex items-start justify-between gap-4 border-b border-rand px-5 py-4", className)}>
      <div className="min-w-0">
        <h2 className="text-base font-semibold tracking-tight">{titel}</h2>
        {beschreibung && <p className="mt-0.5 text-sm text-gedaempft">{beschreibung}</p>}
      </div>
      {aktionen && <div className="flex shrink-0 items-center gap-2">{aktionen}</div>}
    </div>
  );
}

export function KarteInhalt({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("px-5 py-4", className)} {...rest} />;
}

export function KarteFuss({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("flex items-center justify-end gap-2 border-t border-rand bg-flaeche-2/50 px-5 py-3", className)}
      {...rest}
    />
  );
}
