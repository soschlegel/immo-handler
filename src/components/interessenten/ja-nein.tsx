"use client";

import { useId } from "react";

/** Ja/Nein-Frage der öffentlichen Formulare: „keine Angabe“ ist immer wählbar, weil niemand antworten muss. */
export function JaNein({ name, frage, hinweis, wert, fehler, onWahl }: { name: string; frage: string; hinweis?: string; wert: boolean | null; fehler?: string; onWahl?: (wert: boolean | null) => void }) {
  const basis = useId();
  const optionen = [
    { wert: "ja", text: "Ja", w: true },
    { wert: "nein", text: "Nein", w: false },
    { wert: "", text: "Keine Angabe", w: null },
  ];
  return (
    <fieldset className="min-w-0" aria-describedby={hinweis ? `${basis}-h` : undefined}>
      <legend className="text-sm font-medium">{frage}</legend>
      {hinweis && (
        <p id={`${basis}-h`} className="mt-1 text-xs text-gedaempft">
          {hinweis}
        </p>
      )}
      <div className="mt-2 flex flex-wrap gap-2">
        {optionen.map((o) => (
          <label key={o.wert} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-rand bg-flaeche px-3.5 text-sm has-checked:border-akzent has-checked:bg-akzent-weich has-checked:text-akzent-weich-text">
            <input type="radio" name={name} value={o.wert} defaultChecked={wert === o.w} onChange={() => onWahl?.(o.w)} className="size-4 accent-akzent" />
            {o.text}
          </label>
        ))}
      </div>
      {fehler && (
        <p role="alert" className="mt-1.5 text-xs font-medium text-fehler">
          {fehler}
        </p>
      )}
    </fieldset>
  );
}
