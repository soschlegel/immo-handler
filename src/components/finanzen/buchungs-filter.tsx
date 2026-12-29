import { ListFilter } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Auswahl } from "@/components/ui/auswahl";
import { buttonKlassen } from "@/components/ui/button";
import { KandidatenFeld } from "@/components/ui/kandidaten-umschalter";
import { ALLE_JAHRE, jahrAuswahlWert } from "@/lib/buchungs-jahr";
import { cn } from "@/lib/cn";
import { ART_BEZEICHNUNG, BUCHUNGS_ARTEN, BUCHUNGS_KATEGORIEN, KATEGORIE_BEZEICHNUNG } from "@/lib/finanzen";
import { OrtsFeld } from "@/components/ui/ortsauswahl";
import type { OrtsOption } from "@/lib/orts-optionen";
import { FilterKlappe } from "@/components/ui/filter-klappe";
import { filterMarken, filterText } from "@/lib/filter-marken";

export interface FilterWerte {
  jahr: string;
  ort: string;
  art: string;
  kategorie: string;
  steuerrelevant: string;
  /** Paket „beleg“: „ohne“ = nur Ausgaben ohne Beleg */
  beleg: string;
}

const ART_OPTIONEN = BUCHUNGS_ARTEN.map((a) => ({ wert: a, text: ART_BEZEICHNUNG[a] }));
const KATEGORIE_OPTIONEN = BUCHUNGS_KATEGORIEN.map((k) => ({ wert: k, text: KATEGORIE_BEZEICHNUNG[k] }));
const STEUER_OPTIONEN = [
  { wert: "ja", text: "nur steuerrelevante" },
  { wert: "nein", text: "nur nicht steuerrelevante" },
];

/** Filter der Buchungsliste als GET-Formular (bleibt im Reiter „Buchungen“). */
export function BuchungsFilter({
  werte,
  jahre,
  orte,
  basis,
  eigentuemer,
  vorweg,
  kandidaten = false,
  standardJahr = "",
}: {
  werte: FilterWerte;
  jahre: number[];
  orte: OrtsOption[];
  basis: string;
  /** gewählter Eigentümer (Paket „eigentuemer“), bleibt beim Filtern erhalten */
  eigentuemer?: { id: string; name: string } | null;
  /** Filter neben dem Formular: Schalter „Kaufkandidaten“, Eigentümer */
  vorweg?: ReactNode;
  /** Umschalter „auch Kaufkandidaten“ bleibt beim Filtern erhalten */
  kandidaten?: boolean;
  /** Vorgabe des Jahresfilters (laufendes Jahr, Paket „navigation“); zählt nicht als gesetzter Filter */
  standardJahr?: string;
}) {
  const gefiltert = Object.entries(werte).some(([k, v]) => (k === "jahr" ? v !== standardJahr : Boolean(v)));
  const marken = filterMarken(basis, { reiter: "buchungen", ...werte, jahr: jahrAuswahlWert(werte.jahr), eigentuemer: eigentuemer?.id, kandidaten: kandidaten ? "1" : "" }, [
    werte.jahr !== standardJahr && { name: "jahr", text: werte.jahr ? `Jahr: ${werte.jahr}` : "alle Jahre", statt: standardJahr },
    werte.ort !== "" && { name: "ort", text: filterText("Ort", orte, werte.ort) },
    werte.art !== "" && { name: "art", text: filterText("Art", ART_OPTIONEN, werte.art) },
    werte.kategorie !== "" && { name: "kategorie", text: filterText("Kategorie", KATEGORIE_OPTIONEN, werte.kategorie) },
    werte.steuerrelevant !== "" && { name: "steuerrelevant", text: STEUER_OPTIONEN.find((o) => o.wert === werte.steuerrelevant)?.text ?? werte.steuerrelevant },
    werte.beleg !== "" && { name: "beleg", text: "ohne Beleg" },
    !!eigentuemer && { name: "eigentuemer", text: `Eigentümer: ${eigentuemer.name}` },
    kandidaten && { name: "kandidaten", text: "auch Kaufkandidaten" },
  ]);
  const feld = "flex min-w-0 flex-col gap-1.5 text-sm font-medium";
  return (
    <FilterKlappe marken={marken} vorweg={vorweg}>
      <form method="get" action={basis} className="grid grid-cols-2 gap-3 @2xl:grid-cols-3 @2xl:items-end @4xl:grid-cols-6">
        <input type="hidden" name="reiter" value="buchungen" />
        {eigentuemer && <input type="hidden" name="eigentuemer" value={eigentuemer.id} />}
        <KandidatenFeld aktiv={kandidaten} />
        <label className={feld}>
          Jahr
          <Auswahl
            name="jahr"
            optionen={[{ wert: ALLE_JAHRE, text: "alle Jahre" }, ...[...new Set([...(standardJahr ? [Number(standardJahr)] : []), ...jahre])].sort((a, b) => b - a).map((j) => ({ wert: String(j), text: String(j) }))]}
            defaultValue={jahrAuswahlWert(werte.jahr)}
          />
        </label>
        <OrtsFeld beschriftung="Ort" name="ort" optionen={orte} leer="Alle Objekte" sofort defaultValue={werte.ort} className="col-span-2 @2xl:col-span-1" />
        <label className={feld}>
          Art
          <Auswahl name="art" optionen={ART_OPTIONEN} leer="alle" defaultValue={werte.art} />
        </label>
        <label className={feld}>
          Kategorie
          <Auswahl
            name="kategorie"
            optionen={KATEGORIE_OPTIONEN}
            leer="alle"
            defaultValue={werte.kategorie}
          />
        </label>
        <label className={cn(feld, "col-span-2 @2xl:col-span-1")}>
          Steuerrelevant
          <Auswahl
            name="steuerrelevant"
            optionen={STEUER_OPTIONEN}
            leer="alle"
            defaultValue={werte.steuerrelevant}
          />
        </label>
        <label className={cn(feld, "col-span-2 @2xl:col-span-1")}>
          Beleg
          <Auswahl name="beleg" optionen={[{ wert: "ohne", text: "ohne Beleg" }]} leer="alle" defaultValue={werte.beleg} />
        </label>
        <div className="col-span-2 flex flex-wrap items-center justify-end gap-3 @2xl:col-span-3 @4xl:col-span-6">
          {gefiltert && (
            <Link
              href={`${basis}?reiter=buchungen${eigentuemer ? `&eigentuemer=${encodeURIComponent(eigentuemer.id)}` : ""}${kandidaten ? "&kandidaten=1" : ""}`}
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
  );
}
