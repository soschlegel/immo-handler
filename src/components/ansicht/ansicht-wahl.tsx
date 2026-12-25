"use client";

// Umschalter der Ansicht (Paket „ansicht“): im Benutzermenü und unter Konto. Wirkt sofort, ohne Speichern-Knopf; die Seite zeichnet sich
// neu, offene Formulare behalten ihre Eingaben.

import { useOptimistic, useTransition } from "react";
import { setzeAnsichtAktion } from "@/app/(app)/konto/ansicht-aktionen";
import { zeigeRueckmeldung } from "@/components/ui/rueckmeldung";
import { ANSICHT_TITEL, ANSICHTEN, type Ansicht } from "@/lib/ansicht/bereiche";
import { cn } from "@/lib/cn";
import { usePersoenlich } from "./persoenlich";

/** Ansicht wechseln, mit sofortiger Anzeige der Wahl. */
export function useAnsichtWechsel() {
  const { ansicht } = usePersoenlich();
  const [gezeigt, zeige] = useOptimistic(ansicht);
  const [laeuft, starte] = useTransition();
  const wechsle = (neu: Ansicht) => {
    if (neu === gezeigt) return;
    starte(async () => {
      zeige(neu);
      const r = await setzeAnsichtAktion(neu);
      zeigeRueckmeldung(r.status === "fehler" ? r.meldung : `Ansicht: ${ANSICHT_TITEL[neu]}`);
    });
  };
  return { ansicht: gezeigt, laeuft, wechsle };
}

export function AnsichtWahl({ className }: { className?: string }) {
  const { ansicht, laeuft, wechsle } = useAnsichtWechsel();
  return (
    <div role="group" aria-label="Ansicht" aria-busy={laeuft || undefined} className={cn("flex rounded-lg border border-rand bg-flaeche-2/60 p-0.5", className)}>
      {/* Reihenfolge wie im Sprachgebrauch: erst die beiden Ansichten, dann beide zusammen. */}
      {([...ANSICHTEN.slice(1), ANSICHTEN[0]] as Ansicht[]).map((a) => (
        <button
          key={a}
          type="button"
          aria-pressed={ansicht === a}
          onClick={() => wechsle(a)}
          className={cn(
            "min-h-9 min-w-0 flex-auto rounded-md px-1 text-xs font-medium whitespace-nowrap transition-colors pointer-coarse:min-h-11",
            ansicht === a ? "bg-flaeche text-text shadow-karte ring-1 ring-rand" : "text-gedaempft hover:text-text",
          )}
        >
          {ANSICHT_TITEL[a]}
        </button>
      ))}
    </div>
  );
}
