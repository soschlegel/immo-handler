import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { KopfAktionen } from "./kopf-aktionen";
import { SeitenErklaerung } from "./seiten-erklaerung";

/**
 * Kopf einer Seite der Verwaltung. Am Handy fließen Titel, Aktionen und Beschreibung in eine umbrechende Zeile: Passen Titel und Aktion
 * nebeneinander, kosten sie nur eine Zeile. Welche Aktion sichtbar bleibt: src/lib/kopf-aktionen.ts.
 */
export function Seitenkopf({
  titel,
  beschreibung,
  erklaerung,
  aktionen,
  vorzeile,
}: {
  titel: ReactNode;
  /** Angaben zum Eintrag (Anschrift, Zeitraum, Stand); immer sichtbar */
  beschreibung?: ReactNode;
  /** Wozu die Seite da ist; am Handy hinter einem Knopf neben dem Titel */
  erklaerung?: ReactNode;
  /** Knöpfe und Links als direkte Kinder oder Fragment, ohne Hülle */
  aktionen?: ReactNode;
  /** Kleine Zeile über dem Titel, z. B. Brotkrumen. */
  vorzeile?: ReactNode;
}) {
  return (
    <header className="seitenkopf mb-3 flex flex-wrap items-center gap-x-2 gap-y-1.5 sm:mb-8 sm:items-end sm:justify-between sm:gap-4">
      {/* Viele Knöpfe rutschen unter den Titel, statt ihn auf Buchstabenbreite zu drücken (Paket „mailversand“). */}
      <div className="contents sm:block sm:min-w-[min(100%,16rem)] sm:flex-1">
        {vorzeile && <div className="order-1 min-w-0 basis-full text-sm text-gedaempft sm:mb-1">{vorzeile}</div>}
        <h1 className={cn("order-2 min-w-0 text-xl font-semibold tracking-tight text-balance sm:text-2xl", !erklaerung && "mr-auto")}>{titel}</h1>
        {beschreibung && <p className="order-4 max-w-2xl min-w-0 basis-full text-sm text-gedaempft sm:mt-1.5">{beschreibung}</p>}
        {erklaerung && <SeitenErklaerung>{erklaerung}</SeitenErklaerung>}
      </div>
      {aktionen && <KopfAktionen>{aktionen}</KopfAktionen>}
    </header>
  );
}
