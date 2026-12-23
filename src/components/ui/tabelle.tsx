import type { HTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

/**
 * Tabelle mit Rahmen und horizontalem Scrollen, wenn sie nicht passt. Der Rahmen ist ein Container: Spalten blenden sich
 * nach der Breite der Tabelle ein (`hidden @2xl:table-cell`), nicht nach der des Fensters – in einer schmalen Spalte
 * einer Detailseite zeigt sie weniger, über die ganze Breite mehr (Paket „breitbild“).
 */
export function Tabelle({ className, ...rest }: HTMLAttributes<HTMLTableElement>) {
  return (
    <div className="@container relative overflow-x-auto rounded-xl border border-rand bg-flaeche shadow-karte">
      <table className={cn("w-full border-collapse text-sm", className)} {...rest} />
    </div>
  );
}

export function TabellenKopf({ className, ...rest }: HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className={cn("bg-flaeche-2/60", className)} {...rest} />;
}

export function TabellenRumpf({ className, ...rest }: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={cn("divide-y divide-rand", className)} {...rest} />;
}

/** Klasse eines zweiten `TabellenRumpf` mit den eingeklappten Zeilen einer `KlappTabelle`. */
export const WEITERE_ZEILEN = "border-t border-rand group-data-[offen=nein]/klapp:hidden print:table-row-group!";

export function Zeile({ className, ...rest }: HTMLAttributes<HTMLTableRowElement>) {
  return <tr className={cn("transition-colors hover:bg-flaeche-2/50", className)} {...rest} />;
}

export function KopfZelle({
  className,
  rechts,
  ...rest
}: ThHTMLAttributes<HTMLTableCellElement> & { rechts?: boolean }) {
  return (
    <th
      scope="col"
      className={cn(
        "border-b border-rand px-4 py-2.5 text-left text-xs font-medium tracking-wide text-gedaempft uppercase",
        rechts && "text-right",
        className,
      )}
      {...rest}
    />
  );
}

export function Zelle({
  className,
  rechts,
  ...rest
}: TdHTMLAttributes<HTMLTableCellElement> & { rechts?: boolean }) {
  return <td className={cn("px-4 py-3 align-middle", rechts && "text-right tabular-nums", className)} {...rest} />;
}
