"use client";

import { useId, type ReactNode } from "react";
import { Karte } from "@/components/ui/karte";

/** Abschnitt einer Formularseite: Karte mit Überschrift; die Abschnittsnavigation der Seite liest `data-abschnitt`. */
export function FormularAbschnitt({ titel, beschreibung, anker, children }: { titel?: string; beschreibung?: ReactNode; /** feste Id der Überschrift für Links von außen (`#schluessel`) */ anker?: string; children: ReactNode }) {
  const eigene = useId();
  const id = anker ?? eigene;
  return (
    <Karte>
      <section aria-labelledby={titel ? id : undefined} className="@container flex flex-col gap-4 p-5">
        {titel && (
          <div>
            <h2 id={id} data-abschnitt tabIndex={-1} className="scroll-mt-20 text-base font-semibold tracking-tight outline-none lg:scroll-mt-6">
              {titel}
            </h2>
            {beschreibung && <p className="mt-1 text-sm text-gedaempft">{beschreibung}</p>}
          </div>
        )}
        {children}
      </section>
    </Karte>
  );
}
