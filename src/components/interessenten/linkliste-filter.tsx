import { ListFilter } from "lucide-react";
import Link from "next/link";
import { Auswahl } from "@/components/ui/auswahl";
import { buttonKlassen } from "@/components/ui/button";
import { FilterKlappe } from "@/components/ui/filter-klappe";
import { filterMarken, filterText } from "@/lib/filter-marken";
import { OrtsFeld } from "@/components/ui/ortsauswahl";
import { LINK_BALD_TAGE, LINK_BEENDET_TAGE, PHASE_TEXT, PHASEN } from "@/lib/interessenten/arten";
import type { OrtsOption } from "@/lib/orts-optionen";

export interface LinkFilterWerte {
  ort: string;
  neuvermietung: string;
  phase: string;
  zustand: string;
  /** „1“: auch abgelaufene und widerrufene */
  beendete: string;
}

const PHASEN_OPTIONEN = PHASEN.map((p) => ({ wert: p, text: PHASE_TEXT[p].titel }));
const ZUSTAENDE = [
  { wert: "bald", text: `läuft in den nächsten ${LINK_BALD_TAGE} Tagen ab` },
  { wert: "gesperrt", text: "gesperrt" },
];

/** Filter der Übersicht „Offene Links“ als GET-Formular. */
export function LinkFilterFormular({ werte, orte, neuvermietungen }: { werte: LinkFilterWerte; orte: OrtsOption[]; neuvermietungen: { wert: string; text: string }[] }) {
  const marken = filterMarken("/interessenten/links", { ...werte }, [
    werte.ort !== "" && { name: "ort", text: filterText("Ort", orte, werte.ort) },
    werte.neuvermietung !== "" && { name: "neuvermietung", text: filterText("Neuvermietung", neuvermietungen, werte.neuvermietung) },
    werte.phase !== "" && { name: "phase", text: filterText("Zeitpunkt", PHASEN_OPTIONEN, werte.phase) },
    werte.zustand !== "" && { name: "zustand", text: filterText("Zustand", ZUSTAENDE, werte.zustand) },
    werte.beendete !== "" && { name: "beendete", text: "auch abgelaufene und widerrufene" },
  ]);
  return (
      <FilterKlappe marken={marken}>
        <form method="get" action="/interessenten/links" className="grid gap-3 @2xl:grid-cols-2 @2xl:items-end @6xl:grid-cols-4">
          <OrtsFeld beschriftung="Ort" name="ort" optionen={orte} leer="Alle Objekte" sofort defaultValue={werte.ort} />
          <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">
            Neuvermietung
            <Auswahl name="neuvermietung" optionen={[{ wert: "", text: "alle" }, ...neuvermietungen]} defaultValue={werte.neuvermietung} />
          </label>
          <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">
            Zeitpunkt
            <Auswahl name="phase" optionen={[{ wert: "", text: "alle" }, ...PHASEN_OPTIONEN]} defaultValue={werte.phase} />
          </label>
          <label className="flex min-w-0 flex-col gap-1.5 text-sm font-medium">
            Zustand
            <Auswahl
              name="zustand"
              optionen={[
                { wert: "", text: "alle" },
                ...ZUSTAENDE,
              ]}
              defaultValue={werte.zustand}
            />
          </label>
          <label className="flex min-h-11 items-center gap-2 text-sm @6xl:col-span-3">
            <input type="checkbox" name="beendete" value="1" defaultChecked={werte.beendete === "1"} className="size-4 shrink-0 accent-akzent" />
            auch abgelaufene und widerrufene der letzten {LINK_BEENDET_TAGE} Tage zeigen
          </label>
          <div className="flex flex-wrap items-center justify-end gap-3">
            {marken.length > 0 && (
              <Link href="/interessenten/links" className={buttonKlassen("geist", "klein")}>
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
