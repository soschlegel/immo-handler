"use client";

// Künftige Vertragspartner als wiederholbare Felder (Paket „interessenten“): in den öffentlichen Formularen und in der Verwaltung.
// Welche Felder je Person erscheinen, bestimmt `felder` – Namen wie in src/server/dienste/interessenten-schemata.ts.

import { Plus, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Auswahl } from "@/components/ui/auswahl";
import { Button } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { cn } from "@/lib/cn";

export interface PersonFeldDefinition {
  name: string;
  beschriftung: string;
  typ?: "text" | "tel" | "email" | "datum" | "euro" | "anrede";
  pflicht?: boolean;
  hinweis?: string;
  /** autocomplete-Wert für die erste Person (die Person selbst füllt aus) */
  autofill?: string;
  breit?: boolean;
}
export type PersonWerteText = Record<string, string>;

export function PersonenFelder({ felder, start, fehler, max, ueberschrift = "Person", hinzufuegen = "Weitere Person hinzufügen" }: { felder: PersonFeldDefinition[]; start: PersonWerteText[]; fehler: Record<string, string>; max: number; ueberschrift?: string; hinzufuegen?: string }) {
  const naechster = useRef(Math.max(start.length, 1));
  const [zeilen, setZeilen] = useState(() => (start.length ? start : [{}]).map((werte, schluessel) => ({ schluessel, werte })));
  const basis = useId();
  return (
    <div className="flex flex-col gap-3">
      {fehler.personen && (
        <p role="alert" className="text-xs font-medium text-fehler">
          {fehler.personen}
        </p>
      )}
      {zeilen.map(({ schluessel, werte }, i) => (
        <fieldset key={schluessel} className="@container relative min-w-0 rounded-lg border border-rand bg-flaeche-2/40 p-3.5">
          <legend className={cn("px-1 text-xs font-medium text-gedaempft", zeilen.length === 1 && "sr-only")}>
            {ueberschrift} {i + 1}
          </legend>
          <div className="felder-raster">
            {felder.map((f) => {
              const name = `personen.${i}.${f.name}`;
              const gemeinsam = { name, defaultValue: werte[f.name] ?? "", autoComplete: i === 0 && f.autofill ? f.autofill : "off" };
              return (
                <Formularfeld key={f.name} id={`${basis}-${schluessel}-${f.name}`} beschriftung={f.beschriftung} pflicht={f.pflicht} hinweis={f.hinweis} fehler={fehler[name]} className={cn(f.breit && "sm:col-span-2")}>
                  {f.typ === "anrede" ? (
                    <Auswahl name={name} defaultValue={werte[f.name] ?? ""} leer="keine Angabe" optionen={[{ wert: "FRAU", text: "Frau" }, { wert: "HERR", text: "Herr" }]} />
                  ) : (
                    <Eingabefeld {...gemeinsam} type={f.typ === "datum" ? "date" : f.typ === "tel" ? "tel" : f.typ === "email" ? "email" : "text"} inputMode={f.typ === "euro" ? "decimal" : undefined} placeholder={f.typ === "euro" ? "0,00" : undefined} />
                  )}
                </Formularfeld>
              );
            })}
          </div>
          {zeilen.length > 1 && (
            <button type="button" onClick={() => setZeilen((z) => z.filter((x) => x.schluessel !== schluessel))} aria-label={`${ueberschrift} ${i + 1} entfernen`} className="absolute -top-1 right-1 flex size-9 items-center justify-center rounded-md text-gedaempft hover:bg-flaeche-2 hover:text-text">
              <X className="size-4" aria-hidden />
            </button>
          )}
        </fieldset>
      ))}
      {zeilen.length < max && (
        <div>
          <Button variante="geist" groesse="klein" onClick={() => setZeilen((z) => [...z, { schluessel: naechster.current++, werte: {} }])}>
            <Plus aria-hidden />
            {hinzufuegen}
          </Button>
        </div>
      )}
    </div>
  );
}
