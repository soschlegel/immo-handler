"use client";

// Monat und Jahr als zwei Felder mit gemeinsamer Beschriftung: Auswahl für den Monat, Zahl für das Jahr. Ersetzt `<input type="month">`, das Firefox
// und Safari am Rechner nur als Textfeld zeigen. Angefangenes bleibt stehen; bis es vollständig ist, gilt der Wert als leer (null), und das steht darunter.

import { useId, useState } from "react";
import { cn } from "@/lib/cn";
import { leseMonat, monatFehlt, MONATSNAMEN, monatsText, type MonatsText } from "@/lib/monat-eingabe";
import { Auswahl } from "./auswahl";
import { Eingabefeld } from "./eingabefeld";

const OPTIONEN = MONATSNAMEN.map((text, i) => ({ wert: String(i + 1).padStart(2, "0"), text }));

interface MonatsfeldProps {
  beschriftung: string;
  /** „JJJJ-MM“ oder null */
  wert: string | null;
  onWert: (wert: string | null) => void;
  /** Was ohne Angabe gilt, z. B. „dieser Monat“ */
  leer: string;
  className?: string;
}

export function Monatsfeld({ beschriftung, wert, onWert, leer, className }: MonatsfeldProps) {
  const id = useId();
  const [text, setText] = useState(() => monatsText(wert));
  // Von außen geänderter Wert ersetzt den Text; Angefangenes steht für null und bleibt.
  const anzeige = leseMonat(text) === wert ? text : monatsText(wert);
  const fehlt = monatFehlt(anzeige);

  const aendern = (neu: MonatsText) => {
    setText(neu);
    const gelesen = leseMonat(neu);
    if (gelesen !== wert) onWert(gelesen);
  };

  return (
    <div role="group" aria-labelledby={`${id}-name`} className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <span id={`${id}-name`} className="text-sm font-medium text-text">
        {beschriftung}
      </span>
      <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] gap-2">
        <Auswahl
          aria-label={`${beschriftung}: Monat`}
          aria-describedby={fehlt ? `${id}-fehlt` : undefined}
          aria-invalid={fehlt === "monat" || undefined}
          className="h-11"
          leer={leer}
          optionen={OPTIONEN}
          value={anzeige.monat}
          // „dieser Monat“ gewählt heißt: keine Angabe, also auch kein Jahr.
          onChange={(e) => aendern(e.target.value ? { ...anzeige, monat: e.target.value } : { monat: "", jahr: "" })}
        />
        <Eingabefeld
          aria-label={`${beschriftung}: Jahr`}
          aria-describedby={fehlt ? `${id}-fehlt` : undefined}
          aria-invalid={fehlt === "jahr" || undefined}
          className="h-11 tabular-nums"
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          placeholder="Jahr"
          value={anzeige.jahr}
          onChange={(e) => aendern({ ...anzeige, jahr: e.target.value })}
        />
      </div>
      {fehlt && (
        <p id={`${id}-fehlt`} role="status" className="text-xs font-medium text-fehler">
          {fehlt === "jahr" ? "Jahr vierstellig angeben" : "Monat wählen"}; bis dahin gilt „{leer}“.
        </p>
      )}
    </div>
  );
}
