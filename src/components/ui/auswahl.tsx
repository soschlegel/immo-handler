import { ChevronDown } from "lucide-react";
import type { SelectHTMLAttributes } from "react";
import { cn } from "@/lib/cn";
import { FELD_KLASSEN } from "./felder";

export interface AuswahlOption {
  wert: string;
  text: string;
  /** Überschrift, unter der die Option steht (`optgroup`); gleiche Gruppen stehen hintereinander */
  gruppe?: string;
}

export interface AuswahlProps extends SelectHTMLAttributes<HTMLSelectElement> {
  optionen: AuswahlOption[];
  /** Eintrag ohne Wert am Anfang, z. B. „Bitte wählen“. */
  leer?: string;
  /** „klein“: niedrig und nur so breit wie der Inhalt, für Zeilen einer Liste */
  groesse?: "normal" | "klein";
}

const option = (o: AuswahlOption) => (
  <option key={o.wert} value={o.wert}>
    {o.text}
  </option>
);

export function Auswahl({ optionen, leer, groesse = "normal", className, ...rest }: AuswahlProps) {
  const klein = groesse === "klein";
  return (
    <div className={cn("relative", klein && "w-fit")}>
      <select className={cn(FELD_KLASSEN, "appearance-none", klein ? "h-8 min-w-max pr-7 pl-2" : "h-10 pr-9", className)} {...rest}>
        {leer !== undefined && <option value="">{leer}</option>}
        {optionen.filter((o) => !o.gruppe).map(option)}
        {[...new Set(optionen.flatMap((o) => (o.gruppe ? [o.gruppe] : [])))].map((g) => (
          <optgroup key={g} label={g}>
            {optionen.filter((o) => o.gruppe === g).map(option)}
          </optgroup>
        ))}
      </select>
      <ChevronDown
        aria-hidden
        className={cn("pointer-events-none absolute top-1/2 size-4 -translate-y-1/2 text-gedaempft", klein ? "right-2" : "right-3")}
      />
    </div>
  );
}
