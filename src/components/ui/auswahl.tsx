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
}

const option = (o: AuswahlOption) => (
  <option key={o.wert} value={o.wert}>
    {o.text}
  </option>
);

export function Auswahl({ optionen, leer, className, ...rest }: AuswahlProps) {
  return (
    <div className="relative">
      <select className={cn(FELD_KLASSEN, "h-10 appearance-none pr-9", className)} {...rest}>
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
        className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-gedaempft"
      />
    </div>
  );
}
