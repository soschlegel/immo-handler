import { ListFilter } from "lucide-react";
import Link from "next/link";
import { Auswahl } from "@/components/ui/auswahl";
import { buttonKlassen } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { FilterKlappe } from "@/components/ui/filter-klappe";
import { KandidatenFeld, KandidatenUmschalter } from "@/components/ui/kandidaten-umschalter";
import { OrtsFeld } from "@/components/ui/ortsauswahl";
import { DOKUMENTE_PFAD, istEingegrenzt, uebersichtHref, uebersichtMarken, type UebersichtWerte } from "@/lib/dokumente/uebersicht-filter";
import type { OrtsOption } from "@/lib/orts-optionen";
import { VORGANG_FILTER_OPTIONEN } from "@/components/vorgang/felder";
import { KATEGORIE_OPTIONEN } from "./felder";

/** Filter der Liste „Alle Dokumente“ als GET-Formular. */
export function UebersichtFilterFormular({ werte, orte, jahre, mitFreigabe }: { werte: UebersichtWerte; orte: OrtsOption[]; jahre: number[]; /** Freigaben gibt es nur mit Mieterzugang (Ansicht der Person) */ mitFreigabe: boolean }) {
  const feld = "flex min-w-0 flex-col gap-1.5 text-sm font-medium";
  const haken = "inline-flex min-h-10 items-center gap-2 text-sm";
  return (
    <FilterKlappe
      marken={uebersichtMarken(werte, orte)}
      vorweg={<KandidatenUmschalter pfad={DOKUMENTE_PFAD} suche={{ ...Object.fromEntries(Object.entries(werte).filter(([, w]) => w)) }} text="Auch Kaufkandidaten und verworfene Objekte" className="self-start sm:-mt-2" />}
    >
      <form method="get" action={DOKUMENTE_PFAD} className="grid grid-cols-2 gap-3 @4xl:grid-cols-8 @4xl:items-end">
        <KandidatenFeld aktiv={werte.kandidaten === "1"} />
        <label className={`${feld} col-span-2`}>
          Titel oder Dateiname
          <Eingabefeld type="search" name="q" defaultValue={werte.q} placeholder="z. B. Teilungserklärung" />
        </label>
        <OrtsFeld beschriftung="Ort" name="ort" optionen={orte} leer="Alle Objekte" sofort defaultValue={werte.ort} className="col-span-2 @4xl:col-span-1" />
        <label className={feld}>
          Art
          <Auswahl name="kategorie" optionen={KATEGORIE_OPTIONEN} leer="alle" defaultValue={werte.kategorie} />
        </label>
        <label className={feld} title="Wie in der Jahresmappe: Abrechnungsjahr, sonst Belegdatum, sonst Tag des Hochladens">
          Jahr
          <Auswahl name="jahr" optionen={jahre.map((j) => ({ wert: String(j), text: String(j) }))} leer="alle" defaultValue={werte.jahr} />
        </label>
        <label className={feld} title="Schaden, Aufgabe, Neuvermietung, Interessent, Kündigung oder Abrechnung">
          Vorgang
          <Auswahl name="vorgang" optionen={VORGANG_FILTER_OPTIONEN} leer="alle" defaultValue={werte.vorgang} />
        </label>
        <label className={`${feld} @4xl:col-span-2`}>
          Sortierung
          <Auswahl name="sortierung" optionen={[{ wert: "titel", text: "nach Titel" }]} leer="neueste zuerst" defaultValue={werte.sortierung} />
        </label>
        <div className="col-span-2 flex flex-wrap items-center gap-x-5 gap-y-1 @4xl:col-span-8">
          {mitFreigabe && (
            <label className={haken}>
              <input type="checkbox" name="mieter" value="1" defaultChecked={werte.mieter === "1"} className="size-4 accent-akzent" />
              für Mieter freigegeben
            </label>
          )}
          <label className={haken}>
            <input type="checkbox" name="ohnedatum" value="1" defaultChecked={werte.ohnedatum === "1"} className="size-4 accent-akzent" />
            ohne Belegdatum
          </label>
          <span className="flex-1" />
          {istEingegrenzt(werte) && (
            <Link href={uebersichtHref({ kandidaten: werte.kandidaten, sortierung: werte.sortierung })} className={buttonKlassen("geist", "klein")}>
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
