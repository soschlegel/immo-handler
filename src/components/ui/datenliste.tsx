import { Fragment } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { brauchtBreite, istLeer, leerSatz, teileEintraege, type DatenEintrag } from "@/lib/datenliste";
import { Verweis } from "./verweis";

/**
 * Beschriftete Werte nebeneinander, je nach Breite der Karte; am Handy zweispaltig, lange Werte über die ganze Breite. Leere Felder
 * stehen gesammelt in einer Zeile darunter, mit Sprung zum Feld (`eintragen`). Einträge mit `aufklappbar` stehen darunter als eigener
 * Block zum Aufklappen (`<details>`, geht ohne JavaScript); sind sie leer, entfallen sie.
 * `schlicht`: Fassung des Mieterbereichs – am Handy untereinander, leere Werte als „–“.
 */
export function Datenliste({ eintraege, className, schlicht = false }: { eintraege: DatenEintrag[]; className?: string; schlicht?: boolean }) {
  const { werte, leere, texte } = teileEintraege(eintraege);
  const liste = schlicht ? eintraege.filter((e) => !e.aufklappbar) : werte;
  return (
    <>
      {liste.length > 0 && (
        <dl
          className={cn(
            "grid gap-x-6 gap-y-4 text-sm sm:grid-cols-[repeat(auto-fill,minmax(min(100%,8.5rem),1fr))]",
            // Dicht gepackt: Ein kurzer Wert füllt die Lücke vor einem breiten.
            !schlicht && "max-sm:grid-flow-row-dense max-sm:grid-cols-2 max-sm:gap-x-4 max-sm:gap-y-3",
            className,
          )}
        >
          {liste.map((e) => (
            <div key={e.titel} className={cn("min-w-0", e.breit && "sm:col-span-full", (schlicht ? e.breit : brauchtBreite(e)) && "max-sm:col-span-full")}>
              <dt className="text-xs font-medium text-gedaempft">{e.titel}</dt>
              <dd className="lesebreite mt-0.5 hyphens-auto break-words whitespace-pre-line">{istLeer(e.wert) ? <span className="text-gedaempft">–</span> : e.wert}</dd>
            </div>
          ))}
        </dl>
      )}
      {!schlicht && leere.length > 0 && (
        <p data-leere-felder className={cn("lesebreite text-sm leading-6 text-gedaempft", liste.length > 0 && "mt-3")}>
          {leerSatz(leere)}:{" "}
          {leere.map((e, i) => (
            <Fragment key={e.titel}>
              {i > 0 && ", "}
              {e.eintragen ? (
                <Verweis imText href={e.eintragen} aria-label={`${e.titel} eintragen`}>
                  {e.titel}
                </Verweis>
              ) : (
                e.titel
              )}
            </Fragment>
          ))}
        </p>
      )}
      {texte.map(({ titel, wert }) => (
        <details key={titel} className="group mt-4 border-t border-rand pt-3 text-sm">
          <summary className={cn("flex cursor-pointer list-none items-center gap-1.5 rounded [&::-webkit-details-marker]:hidden", !schlicht && "max-sm:min-h-10")}>
            <ChevronRight aria-hidden className="size-4 shrink-0 text-gedaempft transition-transform group-open:rotate-90" />
            <span className="shrink-0 text-xs font-medium text-gedaempft">{titel}</span>
            <span className="line-clamp-1 min-w-0 flex-1 break-words text-gedaempft group-open:hidden print:hidden">{wert}</span>
          </summary>
          <div className="lesebreite mt-2 break-words whitespace-pre-line">{wert}</div>
        </details>
      ))}
    </>
  );
}
