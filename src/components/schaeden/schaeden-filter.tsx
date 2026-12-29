import { ListFilter } from "lucide-react";
import Link from "next/link";
import { Auswahl } from "@/components/ui/auswahl";
import { buttonKlassen } from "@/components/ui/button";
import { FilterKlappe } from "@/components/ui/filter-klappe";
import { filterMarken, filterText } from "@/lib/filter-marken";
import { OrtsFeld } from "@/components/ui/ortsauswahl";
import type { OrtsOption } from "@/lib/orts-optionen";
import { DRINGLICHKEIT_OPTIONEN, STATUS_OPTIONEN } from "./felder";

export interface SchaedenFilterWerte {
  /** „offen“ (Standard), „abgeschlossen“, „alle“ oder ein Status */
  status: string;
  dringlichkeit: string;
  ort: string;
}

const STAENDE = [{ wert: "offen", text: "offen" }, { wert: "abgeschlossen", text: "abgeschlossen" }, ...STATUS_OPTIONEN, { wert: "alle", text: "alle" }];

/** Filter der Schadensliste als GET-Formular. Standard: offene Schäden. */
export function SchaedenFilterFormular({ werte, orte }: { werte: SchaedenFilterWerte; orte: OrtsOption[] }) {
  const marken = filterMarken("/schaeden", { ...werte }, [
    werte.status !== "offen" && { name: "status", text: filterText("Status", STAENDE, werte.status) },
    werte.dringlichkeit !== "" && { name: "dringlichkeit", text: filterText("Dringlichkeit", DRINGLICHKEIT_OPTIONEN, werte.dringlichkeit) },
    werte.ort !== "" && { name: "ort", text: filterText("Ort", orte, werte.ort) },
  ]);
  const feld = "flex min-w-0 flex-col gap-1.5 text-sm font-medium";
  return (
      <FilterKlappe marken={marken}>
        <form method="get" action="/schaeden" className="grid grid-cols-2 gap-3 @4xl:grid-cols-[repeat(3,minmax(0,1fr))_auto] @4xl:items-end">
          <label className={feld}>
            Status
            <Auswahl
              name="status"
              optionen={STAENDE}
              defaultValue={werte.status}
            />
          </label>
          <label className={feld}>
            Dringlichkeit
            <Auswahl name="dringlichkeit" optionen={DRINGLICHKEIT_OPTIONEN} leer="alle" defaultValue={werte.dringlichkeit} />
          </label>
          <OrtsFeld beschriftung="Ort" name="ort" optionen={orte} leer="Alle Objekte" sofort defaultValue={werte.ort} />
          <div className="col-span-2 flex flex-wrap items-center justify-end gap-3 @4xl:col-span-1">
            {marken.length > 0 && (
              <Link href="/schaeden" className={buttonKlassen("geist", "klein")}>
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
