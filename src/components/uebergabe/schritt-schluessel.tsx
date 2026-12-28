"use client";

import { Minus, Plus, Trash2 } from "lucide-react";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { MAX_SCHLUESSEL } from "@/lib/uebergabe";
import { GROSS, GrosseEingabe, SchrittTitel } from "./aufnahme-teile";

export interface SchluesselZeile {
  art: string;
  anzahl: number;
  notiz: string;
}

/** Schritt „Schlüssel“: Art, Anzahl mit großen Knöpfen, Notiz. Zeilen mit Anzahl 0 werden nicht gespeichert. */
export function SchrittSchluessel({
  schluessel,
  setSchluessel,
  feldFehler,
}: {
  schluessel: SchluesselZeile[];
  setSchluessel: (f: (s: SchluesselZeile[]) => SchluesselZeile[]) => void;
  feldFehler: Record<string, string>;
}) {
  const id = useId();
  const setze = (i: number, teil: Partial<SchluesselZeile>) => setSchluessel((alt) => alt.map((s, j) => (j === i ? { ...s, ...teil } : s)));
  return (
    <div>
      <SchrittTitel titel="Schlüssel" text="Anzahl je Schlüsselart. Sind an der Wohnung Schlüssel gepflegt, stehen sie als Vorschlag da: bitte nachzählen. Arten mit 0 erscheinen nicht im Protokoll." />
      <ul className="flex flex-col gap-3">
        {schluessel.map((s, i) => {
          const fehler = feldFehler[`schluessel.${i}.art`] ?? feldFehler[`schluessel.${i}.anzahl`];
          return (
            <li key={i} className="rounded-xl border border-rand bg-flaeche p-3">
              <div className="flex items-center gap-2">
                <label htmlFor={`${id}-${i}`} className="sr-only">
                  Schlüsselart
                </label>
                <GrosseEingabe
                  id={`${id}-${i}`}
                  value={s.art}
                  onChange={(e) => setze(i, { art: e.target.value })}
                  placeholder="Art, z. B. Wohnungstür"
                  className="min-w-0 flex-1 font-medium"
                />
                <Button
                  variante="geist"
                  className={cn(GROSS, "w-12 shrink-0")}
                  aria-label={`${s.art || "Zeile"} entfernen`}
                  onClick={() => setSchluessel((alt) => alt.filter((_, j) => j !== i))}
                >
                  <Trash2 aria-hidden />
                </Button>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <Button
                  variante="sekundaer"
                  className={cn(GROSS, "w-12 shrink-0")}
                  aria-label={`${s.art}: einen weniger`}
                  disabled={s.anzahl <= 0}
                  onClick={() => setze(i, { anzahl: Math.max(0, s.anzahl - 1) })}
                >
                  <Minus aria-hidden />
                </Button>
                <output aria-live="polite" aria-label={`Anzahl ${s.art}`} className="w-12 text-center text-xl font-semibold tabular-nums">
                  {s.anzahl}
                </output>
                <Button
                  variante="sekundaer"
                  className={cn(GROSS, "w-12 shrink-0")}
                  aria-label={`${s.art}: einen mehr`}
                  disabled={s.anzahl >= 99}
                  onClick={() => setze(i, { anzahl: Math.min(99, s.anzahl + 1) })}
                >
                  <Plus aria-hidden />
                </Button>
                <label htmlFor={`${id}-${i}-notiz`} className="sr-only">
                  Notiz
                </label>
                <GrosseEingabe
                  id={`${id}-${i}-notiz`}
                  value={s.notiz}
                  onChange={(e) => setze(i, { notiz: e.target.value })}
                  placeholder="Notiz"
                  className="min-w-0 flex-1"
                />
              </div>
              {fehler && (
                <p role="alert" className="mt-1 text-xs font-medium text-fehler">
                  {fehler}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {schluessel.length < MAX_SCHLUESSEL && (
        <Button
          variante="sekundaer"
          className={cn(GROSS, "mt-3 w-full")}
          onClick={() => setSchluessel((alt) => [...alt, { art: "", anzahl: 1, notiz: "" }])}
        >
          <Plus aria-hidden /> Schlüsselart hinzufügen
        </Button>
      )}
    </div>
  );
}
