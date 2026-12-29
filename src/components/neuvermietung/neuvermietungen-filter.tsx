import { ListFilter } from "lucide-react";
import Link from "next/link";
import { Auswahl } from "@/components/ui/auswahl";
import { buttonKlassen } from "@/components/ui/button";
import { FilterKlappe } from "@/components/ui/filter-klappe";
import { filterMarken, filterText } from "@/lib/filter-marken";
import { OrtsFeld } from "@/components/ui/ortsauswahl";
import type { OrtsOption } from "@/lib/orts-optionen";

export interface NeuvermietungFilterWerte {
  /** „offen“ (Standard), „abgeschlossen“ oder „alle“ */
  zustand: string;
  ort: string;
}

/** Filter der Neuvermietungen als GET-Formular. Standard: offene. */
export function NeuvermietungenFilterFormular({ werte, orte }: { werte: NeuvermietungFilterWerte; orte: OrtsOption[] }) {
  const marken = filterMarken("/interessenten", { ...werte }, [
    werte.zustand !== "offen" && { name: "zustand", text: filterText("Zustand", [], werte.zustand) },
    werte.ort !== "" && { name: "ort", text: filterText("Ort", orte, werte.ort) },
  ]);
  return (
      <FilterKlappe marken={marken}>
        <form method="get" action="/interessenten" className="grid gap-3 @2xl:grid-cols-[repeat(2,minmax(0,1fr))_auto] @2xl:items-end">
          <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">
            Zustand
            <Auswahl name="zustand" optionen={[{ wert: "offen", text: "offen" }, { wert: "abgeschlossen", text: "abgeschlossen" }, { wert: "alle", text: "alle" }]} defaultValue={werte.zustand} />
          </label>
          <OrtsFeld beschriftung="Ort" name="ort" optionen={orte} leer="Alle Objekte" sofort defaultValue={werte.ort} />
          <div className="flex flex-wrap items-center justify-end gap-3">
            {marken.length > 0 && (
              <Link href="/interessenten" className={buttonKlassen("geist", "klein")}>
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
