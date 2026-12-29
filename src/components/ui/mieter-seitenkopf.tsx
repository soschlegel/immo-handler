import type { ReactNode } from "react";

/** Seitenkopf im Mieterbereich: schlicht, ohne Menü „Weitere Aktionen“ und ohne eigene Fassung am Handy (Verwaltung: `Seitenkopf`). */
export function MieterSeitenkopf({
  titel,
  beschreibung,
  aktionen,
  vorzeile,
}: {
  titel: ReactNode;
  beschreibung?: ReactNode;
  aktionen?: ReactNode;
  /** Kleine Zeile über dem Titel, z. B. Brotkrumen. */
  vorzeile?: ReactNode;
}) {
  return (
    <header className="seitenkopf mb-8 flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
      {/* Viele Knöpfe rutschen unter den Titel, statt ihn auf Buchstabenbreite zu drücken (Paket „mailversand“). */}
      <div className="min-w-0 sm:min-w-[min(100%,16rem)] sm:flex-1">
        {vorzeile && <div className="mb-1 text-sm text-gedaempft">{vorzeile}</div>}
        <h1 className="text-2xl font-semibold tracking-tight text-balance">{titel}</h1>
        {beschreibung && <p className="mt-1.5 max-w-2xl text-sm text-gedaempft">{beschreibung}</p>}
      </div>
      {aktionen && <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2">{aktionen}</div>}
    </header>
  );
}
