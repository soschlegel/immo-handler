import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Leerer Zustand einer Liste oder Seite: groß mit Symbol, Titel, Text und Aktion; `kompakt` als ruhige Zeile (Symbol
 * und Text, z. B. „Keine Buchungen.“) innerhalb von Reitern und Abschnitten. Nie über die ganze Breite eines großen Monitors.
 */
export function LeererZustand({
  icon: Icon,
  titel,
  text,
  aktion,
  kompakt = false,
  className,
}: {
  icon?: LucideIcon;
  titel: ReactNode;
  text?: ReactNode;
  aktion?: ReactNode;
  kompakt?: boolean;
  className?: string;
}) {
  if (kompakt) {
    return (
      <div className={cn("tabellenbreite-weit flex items-center gap-3 rounded-xl border border-dashed border-rand-stark px-5 py-6 text-sm text-gedaempft", className)}>
        {Icon && <Icon className="size-4 shrink-0" aria-hidden />}
        <p>
          {titel}
          {text && <> {text}</>}
        </p>
        {aktion}
      </div>
    );
  }
  return (
    <div
      className={cn(
        "tabellenbreite-weit flex flex-col items-center justify-center rounded-xl border border-dashed border-rand-stark px-6 py-14 text-center",
        className,
      )}
    >
      {Icon && (
        <div className="mb-4 flex size-11 items-center justify-center rounded-full bg-akzent-weich text-akzent-weich-text">
          <Icon className="size-5" aria-hidden />
        </div>
      )}
      <h3 className="text-base font-semibold tracking-tight">{titel}</h3>
      {text && <p className="mt-1 max-w-md text-sm text-gedaempft">{text}</p>}
      {aktion && <div className="mt-5">{aktion}</div>}
    </div>
  );
}
