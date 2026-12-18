"use client";

import type { ReactNode } from "react";
import { FormularDialog } from "@/components/formular/formular-dialog";
import type { Aktion } from "@/components/formular/typen";

/**
 * „Vorschlag übernehmen“: zeigt die Werte vorab (Vorschau) und fragt nach, bevor vorhandene Posten
 * ersetzt werden. Erst „Übernehmen“ ändert die Abrechnung.
 */
export function KiUebernehmenDialog({
  aktion,
  versteckt,
  vorschau,
  vorhandenePosten,
  neuePosten,
}: {
  aktion: Aktion;
  versteckt: Record<string, string>;
  vorschau: ReactNode;
  vorhandenePosten: number;
  neuePosten: number;
}) {
  const rueckfrage = vorhandenePosten > 0 && neuePosten > 0;
  return (
    <FormularDialog
      knopf="Vorschlag übernehmen"
      knopfVariante="primaer"
      titel="KI-Vorschlag übernehmen?"
      beschreibung="Diese Werte werden in die Abrechnung übernommen. Leere Werte bleiben unverändert; Art und Jahr ändern sich nicht."
      aktion={aktion}
      felder={[]}
      versteckt={versteckt}
      absenden="Übernehmen"
      vorspann={vorschau}
      zusatz={
        rueckfrage
          ? () => (
              <label className="flex items-start gap-2 rounded-lg border border-warnung/40 bg-warnung-weich p-3 text-sm">
                <input type="checkbox" name="postenErsetzen" className="mt-0.5 size-4 accent-akzent" />
                <span>
                  Die vorhandenen {vorhandenePosten} Posten durch die {neuePosten} vorgeschlagenen ersetzen.
                </span>
              </label>
            )
          : undefined
      }
    />
  );
}
