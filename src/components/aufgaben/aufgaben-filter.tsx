import { ListFilter } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Auswahl } from "@/components/ui/auswahl";
import { buttonKlassen } from "@/components/ui/button";
import { KandidatenFeld } from "@/components/ui/kandidaten-umschalter";
import { filterMarken, filterText } from "@/lib/filter-marken";
import { PRIORITAET_OPTIONEN, STATUS_OPTIONEN } from "./felder";
import { OrtsFeld } from "@/components/ui/ortsauswahl";
import type { OrtsOption } from "@/lib/orts-optionen";
import { FilterKlappe } from "@/components/ui/filter-klappe";

export interface AufgabenFilterWerte {
  /** „offen“ (Standard), „alle“ oder ein Status */
  status: string;
  prioritaet: string;
  ort: string;
  faellig: string;
}

const FAELLIG_OPTIONEN = [
  { wert: "ueberfaellig", text: "überfällig" },
  { wert: "bald", text: "bald fällig (7 Tage)" },
];

/** Filter der Aufgabenliste als GET-Formular. Standard: offene Aufgaben. */
export function AufgabenFilterFormular({
  werte,
  orte,
  basis,
  kandidaten = false,
  vorweg,
}: {
  werte: AufgabenFilterWerte;
  orte: OrtsOption[];
  basis: string;
  /** Umschalter „auch Kaufkandidaten“ bleibt beim Filtern erhalten */
  kandidaten?: boolean;
  /** Filter neben dem Formular (Schalter „Kaufkandidaten“) */
  vorweg?: ReactNode;
}) {
  const marken = filterMarken(basis, { ...werte, kandidaten: kandidaten ? "1" : "" }, [
    werte.status !== "offen" && { name: "status", text: filterText("Status", [{ wert: "alle", text: "alle" }, ...STATUS_OPTIONEN], werte.status) },
    werte.prioritaet !== "" && { name: "prioritaet", text: filterText("Priorität", PRIORITAET_OPTIONEN, werte.prioritaet) },
    werte.ort !== "" && { name: "ort", text: filterText("Ort", orte, werte.ort) },
    werte.faellig !== "" && { name: "faellig", text: filterText("Fälligkeit", FAELLIG_OPTIONEN, werte.faellig) },
    kandidaten && { name: "kandidaten", text: "auch Kaufkandidaten" },
  ]);
  const gefiltert = werte.status !== "offen" || Boolean(werte.prioritaet || werte.ort || werte.faellig);
  const feld = "flex min-w-0 flex-col gap-1.5 text-sm font-medium";
  return (
    <FilterKlappe marken={marken} vorweg={vorweg}>
      <form method="get" action={basis} className="grid grid-cols-2 gap-3 @4xl:grid-cols-[repeat(4,minmax(0,1fr))_auto] @4xl:items-end">
        <KandidatenFeld aktiv={kandidaten} />
        <label className={feld}>
          Status
          <Auswahl
            name="status"
            optionen={[{ wert: "offen", text: "offen (nicht erledigt)" }, ...STATUS_OPTIONEN, { wert: "alle", text: "alle" }]}
            defaultValue={werte.status}
          />
        </label>
        <label className={feld}>
          Priorität
          <Auswahl name="prioritaet" optionen={PRIORITAET_OPTIONEN} leer="alle" defaultValue={werte.prioritaet} />
        </label>
        <OrtsFeld beschriftung="Ort" name="ort" optionen={orte} leer="Alle Objekte" sofort defaultValue={werte.ort} />
        <label className={feld}>
          Fälligkeit
          <Auswahl
            name="faellig"
            optionen={FAELLIG_OPTIONEN}
            leer="alle"
            defaultValue={werte.faellig}
          />
        </label>
        <div className="col-span-2 flex flex-wrap items-center justify-end gap-3 @4xl:col-span-1">
          {gefiltert && (
            <Link href={kandidaten ? `${basis}?kandidaten=1` : basis} className={buttonKlassen("geist", "klein")}>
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
