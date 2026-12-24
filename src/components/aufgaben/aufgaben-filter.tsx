import { ListFilter } from "lucide-react";
import Link from "next/link";
import { Auswahl } from "@/components/ui/auswahl";
import { buttonKlassen } from "@/components/ui/button";
import { KandidatenFeld } from "@/components/ui/kandidaten-umschalter";
import { Karte } from "@/components/ui/karte";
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

/** Filter der Aufgabenliste als GET-Formular. Standard: offene Aufgaben. */
export function AufgabenFilterFormular({
  werte,
  orte,
  basis,
  kandidaten = false,
}: {
  werte: AufgabenFilterWerte;
  orte: OrtsOption[];
  basis: string;
  /** Umschalter „auch Kaufkandidaten“ bleibt beim Filtern erhalten */
  kandidaten?: boolean;
}) {
  const gefiltert = werte.status !== "offen" || Boolean(werte.prioritaet || werte.ort || werte.faellig);
  const feld = "flex min-w-0 flex-col gap-1.5 text-sm font-medium";
  return (
    <Karte className="mb-4 p-4">
    <FilterKlappe aktiv={[werte.status !== "offen", werte.prioritaet, werte.ort, werte.faellig].filter(Boolean).length}>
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
            optionen={[
              { wert: "ueberfaellig", text: "überfällig" },
              { wert: "bald", text: "bald fällig (7 Tage)" },
            ]}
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
    </Karte>
  );
}
