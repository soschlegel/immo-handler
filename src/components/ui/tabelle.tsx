import type { HTMLAttributes, TdHTMLAttributes, ThHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

/**
 * Tabelle mit Rahmen und horizontalem Scrollen, wenn sie nicht passt. Der Rahmen ist ein Container: Spalten blenden sich
 * nach der Breite der Tabelle ein (`hidden @2xl:table-cell`), nicht nach der des Fensters – in einer schmalen Spalte
 * einer Detailseite zeigt sie weniger, über die ganze Breite mehr (Paket „breitbild“).
 */
export function Tabelle({
  className,
  karten = false,
  ...rest
}: HTMLAttributes<HTMLTableElement> & {
  /**
   * Unter 32 rem Breite (Handy) wird jede Zeile zur Karte (Paket „optik“, `.karten` in globals.css): die erste Zelle links,
   * ein Betrag (`rechts`) rechts daneben, die letzte Zelle mit `AKTIONS_ZELLE` ganz rechts; Zellen mit `KARTE_UNTEN` stehen in
   * einer eigenen Zeile darunter. Nichts scrollt dann waagerecht.
   */
  karten?: boolean;
}) {
  return (
    <div className="@container relative overflow-x-auto rounded-xl border border-rand bg-flaeche shadow-karte">
      <table className={cn("w-full border-collapse text-sm", karten && "karten", className)} {...rest} />
    </div>
  );
}

export function TabellenKopf({ className, ...rest }: HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className={cn("bg-flaeche-2/60", className)} {...rest} />;
}

export function TabellenRumpf({ className, ...rest }: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={cn("divide-y divide-rand", className)} {...rest} />;
}

/** Zelle einer Karte, die unter der Kopfzeile die ganze Breite nutzt (`Tabelle karten`). */
export const KARTE_UNTEN = "karte-unten";
/** Zelle, deren Kinder in Karten einzeln stehen: der Titel oben, ein Kind mit `KARTE_UNTEN` darunter in ganzer Breite. */
export const KARTE_OFFEN = "karte-offen";
/** Zeile mit einer einzigen Zelle über alle Spalten: Überschrift eines Abschnitts oder Jahres. */
export const ZWISCHENZEILE = "karte-zwischenzeile";
/** Zelle mit `ZeilenAktionen`, in Karten oben rechts. */
export const AKTIONS_ZELLE = "karte-aktionen align-top pr-2 pl-0";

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
