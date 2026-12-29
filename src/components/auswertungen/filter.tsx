// Filter der Auswertungen als GET-Formular (Paket „auswertungen“): Die Wahl steht in der Adresse, „Zurück“ und Teilen funktionieren.

import { ListFilter } from "lucide-react";
import { EigentuemerFeld } from "@/components/eigentuemer/eigentuemer-feld";
import { Auswahl } from "@/components/ui/auswahl";
import { buttonKlassen } from "@/components/ui/button";
import { FilterKlappe } from "@/components/ui/filter-klappe";
import { KandidatenFeld } from "@/components/ui/kandidaten-umschalter";
import { Karte } from "@/components/ui/karte";
import { OrtsFeld } from "@/components/ui/ortsauswahl";
import type { AuswertungsWahl } from "@/lib/auswertungen/wahl";
import { filterMarken } from "@/lib/filter-marken";
import type { OrtsOption } from "@/lib/orts-optionen";

export function AuswertungsFilter({ wahl, jahre, orte, eigentuemer, kandidaten }: { wahl: AuswertungsWahl; jahre: number[]; orte: OrtsOption[]; eigentuemer: { id: string; name: string }[]; kandidaten: boolean }) {
  const feld = "flex min-w-0 flex-col gap-1.5 text-sm font-medium";
  const optionen = [...new Set([...jahre, wahl.von, wahl.bis])].sort((a, b) => b - a).map((j) => ({ wert: String(j), text: String(j) }));
  const ort = wahl.ort ? `${wahl.ort.art}:${wahl.ort.id}` : "";
  const marken = filterMarken("/auswertungen", { reiter: wahl.thema, von: String(wahl.von), bis: String(wahl.bis), ort, eigentuemer: wahl.eigentuemerId ?? "", kandidaten: kandidaten ? "1" : "" }, [
    !!ort && { name: "ort", text: `Ort: ${orte.find((o) => o.wert === ort)?.text ?? "gewählt"}` },
    !!wahl.eigentuemerId && { name: "eigentuemer", text: `Eigentümer: ${eigentuemer.find((e) => e.id === wahl.eigentuemerId)?.name ?? "gewählt"}` },
  ]);
  return (
    <Karte className="mb-4 p-4">
      <FilterKlappe marken={marken}>
        <form method="get" action="/auswertungen" className="grid grid-cols-2 gap-3 @2xl:grid-cols-4 @2xl:items-end @4xl:grid-cols-6" data-testid="auswertungen-filter">
          <input type="hidden" name="reiter" value={wahl.thema} />
          <KandidatenFeld aktiv={kandidaten} />
          <label className={feld}>
            Von
            <Auswahl name="von" optionen={optionen} defaultValue={String(wahl.von)} key={`von-${wahl.von}`} />
          </label>
          <label className={feld}>
            Bis
            <Auswahl name="bis" optionen={optionen} defaultValue={String(wahl.bis)} key={`bis-${wahl.bis}`} />
          </label>
          <OrtsFeld beschriftung="Objekt oder Einheit" name="ort" optionen={orte} leer="Alle Objekte" sofort defaultValue={wahl.ort ? `${wahl.ort.art}:${wahl.ort.id}` : ""} className="col-span-2" />
          <EigentuemerFeld eigentuemer={eigentuemer} wert={wahl.eigentuemerId ?? ""} className={feld} />
          <div className="col-start-2 flex items-end justify-end @2xl:col-start-auto">
            <button type="submit" className={buttonKlassen("primaer", "normal")}>
              <ListFilter aria-hidden />
              Anwenden
            </button>
          </div>
        </form>
      </FilterKlappe>
    </Karte>
  );
}
