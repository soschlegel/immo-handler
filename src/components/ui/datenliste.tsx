import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Beschriftete Werte in zwei Spalten (schmal: untereinander). Leere Werte erscheinen als „–“. */
export function Datenliste({
  eintraege,
  className,
}: {
  eintraege: { titel: string; wert: ReactNode; breit?: boolean }[];
  className?: string;
}) {
  return (
    <dl className={cn("grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2", className)}>
      {eintraege.map(({ titel, wert, breit }) => (
        <div key={titel} className={cn("min-w-0", breit && "sm:col-span-2")}>
          <dt className="text-xs font-medium text-gedaempft">{titel}</dt>
          <dd className="mt-0.5 break-words whitespace-pre-line">
            {wert === null || wert === undefined || wert === "" ? <span className="text-gedaempft">–</span> : wert}
          </dd>
        </div>
      ))}
    </dl>
  );
}
