// Karte „Einrichten“ auf der Übersicht (Paket „einstieg“): erscheint, solange nötige Punkte offen sind; je Person
// wegklickbar, kehrt mit neuen nötigen Punkten zurück (src/lib/einrichtung/auswertung.ts, Regel 3).

import { ListChecks } from "lucide-react";
import { blendeKarteAusAktion } from "@/app/(app)/einrichten/aktionen";
import { Karte } from "@/components/ui/karte";
import { Verweis } from "@/components/ui/verweis";
import { cn } from "@/lib/cn";
import { fortschrittText } from "@/lib/einrichtung/auswertung";
import { AktionsKnopf } from "./aktions-knopf";

export interface KarteDaten {
  fortschritt: { erledigt: number; gesamt: number };
  pruefungen: { id: string; titel: string; anzahl: number }[];
  weitere: number;
}

export function EinrichtungsKarte({ karte, wegklicken, knapp = false, className }: { karte: KarteDaten; wegklicken: boolean; /** am Handy nur Fortschritt und Link (unten auf der Übersicht) */ knapp?: boolean; className?: string }) {
  return (
    <Karte className={className} data-einrichtung-karte>
      <div className="flex items-start gap-3 px-4 pt-4 sm:px-5">
        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-akzent-weich text-akzent-weich-text">
          <ListChecks className="size-4" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-semibold tracking-tight">Einrichten</h2>
          <p className="mt-0.5 text-sm text-gedaempft">{fortschrittText(karte.fortschritt)}.<span className={cn(knapp && "max-sm:hidden")}> Noch offen:</span></p>
        </div>
        {wegklicken && <AktionsKnopf aktion={blendeKarteAusAktion} text="Karte ausblenden" symbol="schliessen" rueckmeldung="Ausgeblendet – kommt wieder, wenn Neues fehlt" nurSymbol />}
      </div>
      <ul className={cn("mt-2 px-4 text-sm sm:px-5", knapp && "max-sm:hidden")}>
        {karte.pruefungen.map((p) => (
          <li key={p.id} className="flex items-baseline gap-2 py-0.5">
            <span aria-hidden className="text-gedaempft">
              •
            </span>
            <span>
              {p.titel} <span className="text-gedaempft">({p.anzahl})</span>
            </span>
          </li>
        ))}
        {karte.weitere > 0 && <li className="py-0.5 text-gedaempft">und {karte.weitere === 1 ? "ein weiterer Punkt" : `${karte.weitere} weitere Punkte`}</li>}
      </ul>
      <div className="px-4 pt-2 pb-4 sm:px-5">
        <Verweis href="/einrichten" className="inline-flex min-h-10 items-center text-sm">Was noch fehlt</Verweis>
      </div>
    </Karte>
  );
}
