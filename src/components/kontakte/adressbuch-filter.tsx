// Filter des Adressbuchs als GET-Formular (Paket „kontakte“). Vorgabe: alle Arten, von den Mietern ohne frühere.

import { ListFilter } from "lucide-react";
import Link from "next/link";
import { Auswahl } from "@/components/ui/auswahl";
import { buttonKlassen } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { FilterKlappe } from "@/components/ui/filter-klappe";
import { filterMarken, filterText } from "@/lib/filter-marken";
import { OrtsFeld } from "@/components/ui/ortsauswahl";
import { cn } from "@/lib/cn";
import { ART_GRUPPEN, type ArtGruppe } from "@/lib/kontakte/adressbuch";
import type { OrtsOption } from "@/lib/orts-optionen";

export interface AdressbuchFilterWerte {
  suche: string;
  gruppen: ArtGruppe[];
  /** „“, „allgemein“, „wohnobjekt:<id>“ oder „wohnung:<id>“ */
  ort: string;
  fruehere: boolean;
  kandidaten: boolean;
}

export function AdressbuchFilterFormular({ werte, orte, gruppen }: { werte: AdressbuchFilterWerte; orte: OrtsOption[]; /** wählbare Gruppen */ gruppen: ArtGruppe[] }) {
  const marken = filterMarken(
    "/kontakte",
    { suche: werte.suche, art: werte.gruppen, ort: werte.ort, fruehere: werte.fruehere ? "1" : "", kandidaten: werte.kandidaten ? "1" : "" },
    [
      werte.suche !== "" && { name: "suche", text: `Suche: ${werte.suche}` },
      ...werte.gruppen.map((g) => ({ name: "art", wert: g, text: ART_GRUPPEN.find((x) => x.id === g)?.titel ?? g })),
      werte.ort !== "" && { name: "ort", text: filterText("Ort", orte, werte.ort) },
      werte.fruehere && { name: "fruehere", text: "auch frühere Mieter" },
      werte.kandidaten && { name: "kandidaten", text: "auch an Kaufkandidaten" },
    ],
  );
  const feld = "flex min-w-0 flex-col gap-1.5 text-sm font-medium";
  return (
      <FilterKlappe marken={marken}>
        <form method="get" action="/kontakte" aria-label="Adressbuch filtern" className="flex flex-col gap-4">
          <div className="grid gap-3 @2xl:grid-cols-[repeat(3,minmax(0,1fr))_auto] @2xl:items-end">
            <label className={feld}>
              Suche
              <Eingabefeld type="search" name="suche" defaultValue={werte.suche} maxLength={100} placeholder="Name, Firma, Telefon, E-Mail …" autoComplete="off" />
            </label>
            <OrtsFeld beschriftung="Ort" name="ort" optionen={orte} leer="Alle Orte" titel="Ort wählen" sofort defaultValue={werte.ort} />
            {/* In einer Ansicht ohne Vermietung bleibt die Wahl nur stehen, wenn sie schon in der Adresse steckt. */}
            <label className={cn(feld, !gruppen.includes("mieter") && !werte.fruehere && "hidden")}>
              Mieter
              <Auswahl
                name="fruehere"
                optionen={[
                  { wert: "", text: "aktuelle und künftige" },
                  { wert: "1", text: "auch frühere" },
                ]}
                defaultValue={werte.fruehere ? "1" : ""}
              />
            </label>
            <div className="flex flex-wrap items-center justify-end gap-3">
              {marken.length > 0 && (
                <Link href="/kontakte" className={buttonKlassen("geist", "klein")}>
                  Filter zurücksetzen
                </Link>
              )}
              <button type="submit" className={buttonKlassen("primaer", "klein")}>
                <ListFilter aria-hidden />
                Anwenden
              </button>
            </div>
          </div>
          <fieldset className="min-w-0">
            <legend className="sr-only">Art</legend>
            <div className="flex flex-wrap gap-x-5 gap-y-1">
              {ART_GRUPPEN.filter((g) => gruppen.includes(g.id) || werte.gruppen.includes(g.id)).map((g) => (
                <label key={g.id} className="inline-flex min-h-9 items-center gap-2 text-sm">
                  <input type="checkbox" name="art" value={g.id} defaultChecked={werte.gruppen.includes(g.id)} className="size-4 shrink-0 accent-akzent" />
                  {g.titel}
                </label>
              ))}
              <label className="inline-flex min-h-9 items-center gap-2 text-sm text-gedaempft">
                <input type="checkbox" name="kandidaten" value="1" defaultChecked={werte.kandidaten} className="size-4 shrink-0 accent-akzent" />
                auch an Kaufkandidaten
              </label>
            </div>
          </fieldset>
        </form>
      </FilterKlappe>
  );
}
