"use client";

import { Children, useId, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { cn } from "@/lib/cn";
import { klappStand, SCHRITT, SICHTBAR } from "@/lib/kurzliste";
import { KlappKnopf } from "./klapp-knopf";

/**
 * Aufzählung, von der nur die ersten Einträge offen stehen (Paket „objektseite“): Kinder sind fertige `<li>`; der Rest klappt
 * an Ort und Stelle auf, in Schritten zu `SCHRITT`. Kurze Listen sehen aus wie immer. `className` (Rahmen) gilt der Hülle,
 * `listenKlasse` den Listen darin. Gedruckt wird immer alles. Für Tabellen gibt es `KurzTabelle`.
 */
export function KurzListe({
  children,
  grenze = SICHTBAR,
  als: Art = "ul",
  className,
  listenKlasse = "divide-y divide-rand",
  knopfKlasse = "border-t border-rand px-3 py-1.5",
  "aria-label": name,
  ...rest
}: {
  children: ReactNode;
  grenze?: number;
  als?: "ul" | "ol";
  className?: string;
  listenKlasse?: string;
  knopfKlasse?: string;
  "aria-label"?: string;
  "data-testid"?: string;
}) {
  const [schritte, setSchritte] = useState(0);
  const id = useId();
  const knopf = useRef<HTMLDivElement>(null);
  const eintraege = Children.toArray(children);
  const stand = klappStand(eintraege.length, grenze, schritte);
  const teile = Array.from({ length: Math.ceil(Math.max(0, eintraege.length - grenze) / SCHRITT) }, (_, i) => eintraege.slice(grenze + i * SCHRITT, grenze + (i + 1) * SCHRITT));

  function setze(neu: number) {
    flushSync(() => setSchritte(neu));
    // Nach dem Zuklappen liegt der Knopf sonst weit über dem Bildschirm.
    if (neu === 0) knopf.current?.scrollIntoView({ block: "nearest" });
  }

  return (
    <div className={className} {...rest}>
      <Art className={listenKlasse} aria-label={name}>
        {eintraege.slice(0, grenze)}
      </Art>
      {teile.length > 0 && (
        <>
          <div id={id}>
            {teile.map((teil, i) => (
              <Art key={i} className={cn(listenKlasse, listenKlasse.includes("divide-y") ? "border-t border-rand" : "mt-3", i >= schritte && "hidden print:block")} aria-label={name ? `${name}, weitere` : undefined}>
                {teil}
              </Art>
            ))}
          </div>
          <div ref={knopf} className={cn(knopfKlasse, "print:hidden")}>
            <KlappKnopf stand={stand} schritte={schritte} setze={setze} inhaltId={id} was={name} />
          </div>
        </>
      )}
    </div>
  );
}
