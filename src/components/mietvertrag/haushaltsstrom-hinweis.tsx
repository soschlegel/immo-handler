// Hinweis zu Haushaltsstrom aus dem Angebot (Paket „bedingungen“): Der Vertrag enthält dazu bewusst keine Regelung und nennt den Betrag nicht.
// Warum: src/lib/wissen/artikel/strom-aus-anlage-im-haus.ts. Ohne Hooks: in Server- und Client-Komponenten nutzbar.

import { Meldung } from "@/components/ui/meldung";
import { Verweis } from "@/components/ui/verweis";
import { euroText } from "@/lib/geld";

export function HaushaltsstromHinweis({ cent, abgezogen = true, className }: { cent: number; /** false: Vorauszahlung seit dem Angebot geändert */ abgezogen?: boolean; className?: string }) {
  return (
    <Meldung className={className}>
      <div className="flex flex-col gap-1.5" data-testid="haushaltsstrom-hinweis">
        <p className="font-medium">Haushaltsstrom steht nicht im Vertrag.</p>
        <p>
          Im Angebot stehen {euroText(cent)} Haushaltsstrom im Monat.{" "}
          {abgezogen
            ? "Der Vertrag nennt diesen Betrag nicht: Die Vorauszahlung auf Betriebskosten ist um ihn kleiner als die Summe im Angebot."
            : "Die Vorauszahlung wurde seitdem geändert. Bitte prüfen Sie, ob Strom darin steckt; auf Betriebskosten gehört er nicht."}
        </p>
        <p>
          Eine Regelung zur Stromlieferung erzeugt die App nicht. Klären Sie vorher, wer den Strom liefert, wie er gemessen und abgerechnet wird und ob
          ein eigener Vertrag nötig ist, und lassen Sie den Wortlaut rechtlich prüfen (Energierecht).{" "}
          <Verweis imText href="/wissen/strom-aus-anlage-im-haus">Strom aus einer Anlage des Hauses</Verweis>
        </p>
      </div>
    </Meldung>
  );
}
