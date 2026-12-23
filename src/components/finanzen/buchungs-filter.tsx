import { ListFilter } from "lucide-react";
import Link from "next/link";
import { Auswahl, type AuswahlOption } from "@/components/ui/auswahl";
import { buttonKlassen } from "@/components/ui/button";
import { KandidatenFeld } from "@/components/ui/kandidaten-umschalter";
import { Karte } from "@/components/ui/karte";
import { ALLE_JAHRE, jahrAuswahlWert } from "@/lib/buchungs-jahr";
import { cn } from "@/lib/cn";
import { ART_BEZEICHNUNG, BUCHUNGS_ARTEN, BUCHUNGS_KATEGORIEN, KATEGORIE_BEZEICHNUNG } from "@/lib/finanzen";
import { FilterKlappe } from "@/components/ui/filter-klappe";

export interface FilterWerte {
  jahr: string;
  ort: string;
  art: string;
  kategorie: string;
  steuerrelevant: string;
  /** Paket „beleg“: „ohne“ = nur Ausgaben ohne Beleg */
  beleg: string;
}

/** Filter der Buchungsliste als GET-Formular (bleibt im Reiter „Buchungen“). */
export function BuchungsFilter({
  werte,
  jahre,
  orte,
  basis,
  eigentuemer,
  kandidaten = false,
  standardJahr = "",
}: {
  werte: FilterWerte;
  jahre: number[];
  orte: AuswahlOption[];
  basis: string;
  /** gewählter Eigentümer (Paket „eigentuemer“), bleibt beim Filtern erhalten */
  eigentuemer?: string;
  /** Umschalter „auch Kaufkandidaten“ bleibt beim Filtern erhalten */
  kandidaten?: boolean;
  /** Vorgabe des Jahresfilters (laufendes Jahr, Paket „navigation“); zählt nicht als gesetzter Filter */
  standardJahr?: string;
}) {
  const gesetzt = Object.entries(werte).filter(([k, v]) => (k === "jahr" ? v !== standardJahr : Boolean(v)));
  const gefiltert = gesetzt.length > 0;
  const feld = "flex min-w-0 flex-col gap-1.5 text-sm font-medium";
  return (
    <Karte className="mb-4 p-4">
    <FilterKlappe aktiv={gesetzt.length}>
      <form method="get" action={basis} className="grid grid-cols-2 gap-3 lg:grid-cols-6 lg:items-end">
        <input type="hidden" name="reiter" value="buchungen" />
        {eigentuemer && <input type="hidden" name="eigentuemer" value={eigentuemer} />}
        <KandidatenFeld aktiv={kandidaten} />
        <label className={feld}>
          Jahr
          <Auswahl
            name="jahr"
            optionen={[{ wert: ALLE_JAHRE, text: "alle Jahre" }, ...[...new Set([...(standardJahr ? [Number(standardJahr)] : []), ...jahre])].sort((a, b) => b - a).map((j) => ({ wert: String(j), text: String(j) }))]}
            defaultValue={jahrAuswahlWert(werte.jahr)}
          />
        </label>
        <label className={cn(feld, "col-span-2 lg:col-span-1")}>
          Ort
          <Auswahl name="ort" optionen={orte} leer="alle" defaultValue={werte.ort} />
        </label>
        <label className={feld}>
          Art
          <Auswahl name="art" optionen={BUCHUNGS_ARTEN.map((a) => ({ wert: a, text: ART_BEZEICHNUNG[a] }))} leer="alle" defaultValue={werte.art} />
        </label>
        <label className={feld}>
          Kategorie
          <Auswahl
            name="kategorie"
            optionen={BUCHUNGS_KATEGORIEN.map((k) => ({ wert: k, text: KATEGORIE_BEZEICHNUNG[k] }))}
            leer="alle"
            defaultValue={werte.kategorie}
          />
        </label>
        <label className={cn(feld, "col-span-2 lg:col-span-1")}>
          Steuerrelevant
          <Auswahl
            name="steuerrelevant"
            optionen={[
              { wert: "ja", text: "nur steuerrelevante" },
              { wert: "nein", text: "nur nicht steuerrelevante" },
            ]}
            leer="alle"
            defaultValue={werte.steuerrelevant}
          />
        </label>
        <label className={cn(feld, "col-span-2 lg:col-span-1")}>
          Beleg
          <Auswahl name="beleg" optionen={[{ wert: "ohne", text: "ohne Beleg" }]} leer="alle" defaultValue={werte.beleg} />
        </label>
        <div className="col-span-2 flex flex-wrap items-center justify-end gap-3 lg:col-span-6">
          {gefiltert && (
            <Link
              href={`${basis}?reiter=buchungen${eigentuemer ? `&eigentuemer=${encodeURIComponent(eigentuemer)}` : ""}${kandidaten ? "&kandidaten=1" : ""}`}
              className={buttonKlassen("geist", "klein")}
            >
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
