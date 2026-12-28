import { KurzListe } from "@/components/ui/kurz-liste";
import type { ReactNode } from "react";
import { ZeilenLink } from "@/components/ui/verweis";
import { Abzeichen } from "@/components/ui/abzeichen";
import { Klapptext } from "@/components/ui/klapptext";
import { cn } from "@/lib/cn";
import { formatiereDatum, heute } from "@/lib/datum";
import { formatiereEuro } from "@/lib/geld";
import { istAktuell, zeitstrahl } from "@/lib/zeitraum";

interface Eintrag {
  id: string;
  beginn: Date;
  ende: Date | null;
  kaltmieteCent: number;
  mieter: { name: string }[];
}

/** Zeitraum der Selbstnutzung (Paket „Häuser“). */
export interface SelbstEintrag {
  id: string;
  beginn: Date;
  ende: Date | null;
  notiz: string | null;
}

type Element = (Eintrag & { typ: "miete" }) | (SelbstEintrag & { typ: "selbst" });

/** Ohne Ende: „seit“ für Begonnenes, „ab“ für einen Beginn in der Zukunft. */
export function zeitraumText(beginn: Date, ende: Date | null): string {
  return ende ? `${formatiereDatum(beginn)} – ${formatiereDatum(ende)}` : `${beginn.getTime() > heute().getTime() ? "ab" : "seit"} ${formatiereDatum(beginn)}`;
}

/**
 * Mietverhältnisse und Selbstnutzungen einer Einheit als Zeitstrahl, neuestes oben, mit Leerständen dazwischen.
 * `selbstAktionen` liefert die Knöpfe (Bearbeiten, Löschen) je Selbstnutzung.
 */
export function Zeitstrahl({
  mietverhaeltnisse,
  selbstnutzungen = [],
  selbstAktionen,
  ohneMieter = false,
  heute,
}: {
  mietverhaeltnisse: Eintrag[];
  selbstnutzungen?: SelbstEintrag[];
  selbstAktionen?: (s: SelbstEintrag) => ReactNode;
  /** Paket „ansicht“: Vermietungen nur als Zeitraum, ohne Mieter, Miete und Link. Weglassen hieße „Leerstand“. */
  ohneMieter?: boolean;
  heute: Date;
}) {
  const alle: Element[] = [
    ...mietverhaeltnisse.map((m) => ({ ...m, typ: "miete" as const })),
    ...selbstnutzungen.map((s) => ({ ...s, typ: "selbst" as const })),
  ];
  const eintraege = zeitstrahl(alle, heute);
  return (
    <KurzListe als="ol" className="relative border-l border-rand pl-5" listenKlasse="flex flex-col gap-3" knopfKlasse="mt-3">
      {eintraege.map((e) => {
        if (e.art === "leerstand") {
          const text = e.bis
            ? `${formatiereDatum(e.von)} – ${formatiereDatum(e.bis)}`
            : `seit ${formatiereDatum(e.von)}`;
          return (
            <li key={`leer-${e.von.getTime()}`} className="relative">
              <span
                aria-hidden
                className="absolute top-3.5 -left-[25px] size-2.5 rounded-full border-2 border-warnung bg-flaeche"
              />
              <div className="rounded-lg border border-dashed border-rand-stark px-4 py-2.5 text-sm text-gedaempft">
                <span className="font-medium text-warnung">Leerstand</span> · {text}
              </div>
            </li>
          );
        }
        const mv = e.eintrag;
        const aktuell = istAktuell(mv, heute);
        const kuenftig = mv.beginn.getTime() > heute.getTime();
        if (mv.typ === "selbst") {
          return (
            <li key={`selbst-${mv.id}`} className="relative">
              <span
                aria-hidden
                className={cn(
                  "absolute top-4 -left-[25px] size-2.5 rounded-full",
                  aktuell ? "bg-text ring-4 ring-flaeche-2" : "bg-rand-stark",
                )}
              />
              <div className="rounded-lg border border-rand bg-flaeche-2/60 px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                  <span className="text-sm font-medium">
                    Selbst genutzt · {zeitraumText(mv.beginn, mv.ende)}
                  </span>
                  <span className="flex items-center gap-2">
                    {aktuell && <Abzeichen ton="akzent">aktuell</Abzeichen>}
                    {kuenftig && <Abzeichen>künftig</Abzeichen>}
                    {selbstAktionen?.(mv)}
                  </span>
                </div>
                {mv.notiz && <Klapptext text={mv.notiz} zeilenumbrueche className="mt-1 text-sm text-gedaempft" />}
              </div>
            </li>
          );
        }
        return (
          <li key={mv.id} className="relative">
            <span
              aria-hidden
              className={cn(
                "absolute top-4 -left-[25px] size-2.5 rounded-full",
                aktuell ? "bg-akzent ring-4 ring-akzent-weich" : "bg-rand-stark",
              )}
            />
            {ohneMieter ? (
              <div className="rounded-lg border border-rand bg-flaeche px-4 py-2.5 text-sm text-gedaempft">
                <span className="font-medium text-text">Vermietet</span> · {zeitraumText(mv.beginn, mv.ende)}
              </div>
            ) : (
            <ZeilenLink art="karte" href={`/mietverhaeltnisse/${mv.id}`}>
              <div className={cn("rounded-xl border bg-flaeche px-4 py-3 shadow-karte transition-colors", aktuell ? "border-akzent/40" : "border-rand")}>
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <span className="text-sm font-medium">{zeitraumText(mv.beginn, mv.ende)}</span>
                <span className="flex items-center gap-2">
                  {aktuell && <Abzeichen ton="akzent">aktuell</Abzeichen>}
                  {kuenftig && <Abzeichen>künftig</Abzeichen>}
                  <span className="text-sm tabular-nums">{formatiereEuro(mv.kaltmieteCent)}</span>
                </span>
              </div>
              <p className="mt-1 text-sm text-gedaempft">{mv.mieter.map((m) => m.name).join(", ")}</p>
              </div>
            </ZeilenLink>
            )}
          </li>
        );
      })}
    </KurzListe>
  );
}
