import { ListFilter } from "lucide-react";
import Link from "next/link";
import { Auswahl } from "@/components/ui/auswahl";
import { buttonKlassen } from "@/components/ui/button";
import { FilterKlappe } from "@/components/ui/filter-klappe";
import { filterMarken, filterText } from "@/lib/filter-marken";
import { OrtsFeld } from "@/components/ui/ortsauswahl";
import type { OrtsOption } from "@/lib/orts-optionen";
import { STAND_OPTIONEN } from "./felder";

export interface InteressentenFilterWerte {
  /** „offen“ (Standard), „beendet“, „alle“ oder ein Stand */
  stand: string;
  ort: string;
}

const STAENDE = [{ wert: "offen", text: "offen" }, { wert: "beendet", text: "beendet" }, ...STAND_OPTIONEN, { wert: "alle", text: "alle" }];

/** Filter der Interessentenliste als GET-Formular. Standard: offene. */
export function InteressentenFilterFormular({ werte, orte }: { werte: InteressentenFilterWerte; orte: OrtsOption[] }) {
  const marken = filterMarken("/interessenten/alle", { ...werte }, [
    werte.stand !== "offen" && { name: "stand", text: filterText("Stand", STAENDE, werte.stand) },
    werte.ort !== "" && { name: "ort", text: filterText("Ort", orte, werte.ort) },
  ]);
  return (
      <FilterKlappe marken={marken}>
        <form method="get" action="/interessenten/alle" className="grid gap-3 @2xl:grid-cols-[repeat(2,minmax(0,1fr))_auto] @2xl:items-end">
          <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">
            Stand
            <Auswahl name="stand" optionen={STAENDE} defaultValue={werte.stand} />
          </label>
          <OrtsFeld beschriftung="Ort" name="ort" optionen={orte} leer="Alle Objekte" sofort defaultValue={werte.ort} />
          <div className="flex flex-wrap items-center justify-end gap-3">
            {marken.length > 0 && (
              <Link href="/interessenten/alle" className={buttonKlassen("geist", "klein")}>
                Filter zurücksetzen
              </Link>
            )}
            <button type="submit" className={buttonKlassen("primaer", "klein")}>
              <ListFilter aria-hidden />
              Anwenden
            </button>
          </div>
        </form>
      </FilterKlappe>
  );
}
