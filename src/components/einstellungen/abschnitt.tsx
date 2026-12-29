// Bausteine der Einstellungs-Bereiche: Abschnitt mit Überschrift und Codeblock mit Kopier-Knopf.

import type { ReactNode } from "react";
import { KopierKnopf } from "@/components/ui/kopier-knopf";

export function Abschnitt({
  titel,
  beschreibung,
  aktionen,
  children,
  id,
}: {
  titel: string;
  beschreibung: ReactNode;
  aktionen?: ReactNode;
  children: ReactNode;
  /** Anker (/einstellungen/…#id); bleibt stabil, weil die App und alte Lesezeichen darauf zeigen. */
  id?: string;
}) {
  return (
    <section id={id} className="flex scroll-mt-6 flex-col gap-3">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-base font-semibold tracking-tight">{titel}</h2>
          <p className="mt-0.5 max-w-2xl text-sm text-gedaempft">{beschreibung}</p>
        </div>
        {aktionen && <div className="shrink-0">{aktionen}</div>}
      </div>
      {children}
    </section>
  );
}

export function Codeblock({ titel, code }: { titel: string; code: string }) {
  return (
    <div className="min-w-0">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium">{titel}</h3>
        <KopierKnopf text={code} />
      </div>
      <pre className="overflow-x-auto rounded-lg border border-rand bg-flaeche-2/60 px-3.5 py-3 font-mono text-xs leading-relaxed">
        {code}
      </pre>
    </div>
  );
}

/** Abstand zwischen den Abschnitten eines Bereichs. */
export function Abschnitte({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-10">{children}</div>;
}
