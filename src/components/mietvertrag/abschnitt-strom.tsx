"use client";

// Formularabschnitt „Strom der Wohnung“ (Paket „hausstrom“): Schalter, Risikohinweis und Bezeichnung der Anlage. Der Betrag kommt aus dem Angebot und
// geht in die Vorauszahlung auf Betriebskosten ein (`schalteStrom`).

import { AlertTriangle } from "lucide-react";
import { Verweis } from "@/components/ui/verweis";
import { STROM_RISIKO } from "@/lib/mietvertrag/strom";
import { Abschnitt, Feld, Haken, useFormular } from "./formular-felder";

export function AbschnittStrom() {
  const { a } = useFormular();
  return (
    <Abschnitt id="strom" titel="6. Strom der Wohnung" beschreibung="Nur, wenn der Strom aus einer Anlage des Hauses kommt und Ihnen berechnet wird, zum Beispiel aus einem Blockheizkraftwerk. Nicht für Solaranlagen.">
      {/* Immer sichtbar: Das Risiko soll vor der Wahl zu lesen sein. */}
      <div role="note" data-testid="strom-risiko" className="flex items-start gap-2.5 rounded-lg border border-warnung/30 bg-warnung-weich px-3.5 py-3 text-sm text-warnung sm:col-span-2">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
        <p className="lesebreite min-w-0 font-medium">
          {STROM_RISIKO}{" "}
          <Verweis imText href="/wissen/strom-aus-anlage-im-haus">Strom aus einer Anlage des Hauses</Verweis>
        </p>
      </div>
      <Haken
        pfad="strom.aktiv"
        beschriftung="Strom der Wohnung aus einer Anlage des Hauses wird über den Vermieter abgerechnet"
        hinweis="Er ist dann in der Vorauszahlung auf Betriebskosten enthalten, nicht in der für Heizung und Warmwasser. Der Vertrag sagt das in einem kurzen Absatz."
        breit
      />
      {a.strom.aktiv && <Feld pfad="strom.anlage" beschriftung="Bezeichnung der Anlage (freiwillig)" platzhalter="z. B. Blockheizkraftwerk im Keller" hinweis="Steht in Klammern hinter „Anlage des Hauses“." breit />}
    </Abschnitt>
  );
}
