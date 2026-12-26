// Hinweis zu Haushaltsstrom aus dem Angebot (Pakete „bedingungen“ und „hausstrom“): Ohne den Schalter „Strom aus einer Anlage des Hauses“ enthält der
// Vertrag dazu keine Regelung und nennt den Betrag nicht; mit ihm steckt er in der Vorauszahlung auf Betriebskosten.
// Warum: src/lib/wissen/artikel/strom-aus-anlage-im-haus.ts. Ohne Hooks: in Server- und Client-Komponenten nutzbar.

import { Meldung } from "@/components/ui/meldung";
import { Verweis } from "@/components/ui/verweis";
import { euroText } from "@/lib/geld";

export function HaushaltsstromHinweis({ cent, abgezogen = true, geregelt = false, className }: { cent: number; /** false: Vorauszahlung seit dem Angebot geändert */ abgezogen?: boolean; /** Schalter an */ geregelt?: boolean; className?: string }) {
  if (geregelt) {
    return (
      <Meldung ton="hinweis" className={className}>
        <p data-testid="haushaltsstrom-geregelt">
          {abgezogen
            ? `Die Vorauszahlung auf Betriebskosten enthält den Strom der Wohnung mit ${euroText(cent)} im Monat aus dem Angebot.`
            : `Im Angebot standen ${euroText(cent)} Haushaltsstrom im Monat. Die Vorauszahlung wurde seitdem geändert: Bitte prüfen Sie, ob der Strom darin steckt.`}
        </p>
      </Meldung>
    );
  }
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
          Klären Sie vorher, wer den Strom liefert, wie er abgerechnet wird und ob ein eigener Vertrag nötig ist. Kommt er aus einer Anlage des Hauses,
          können Sie das mit dem Schalter im Abschnitt „Strom der Wohnung“ im Mietvertrag regeln.{" "}
          <Verweis imText href="/wissen/strom-aus-anlage-im-haus">Strom aus einer Anlage des Hauses</Verweis>
        </p>
      </div>
    </Meldung>
  );
}
