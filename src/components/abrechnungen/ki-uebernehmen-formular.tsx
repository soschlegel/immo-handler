"use client";

import type { ReactNode } from "react";
import { FormularAbschnitt } from "@/components/formular/formular-abschnitt";
import { FormularSeite, type FormularSeiteKopf } from "@/components/formular/formular-seite";
import type { Aktion } from "@/components/formular/typen";

/**
 * „Übernehmen“ für den Vorschlag eines Dokuments: zeigt vorab genau die Änderungen (Vorschau), fragt nach,
 * bevor Posten aus diesem Dokument ersetzt werden, und bietet an, die von der KI erkannte Rolle zu setzen.
 * Erst „Übernehmen“ ändert die Abrechnung.
 */
export function KiUebernehmenFormular({
  aktion,
  versteckt,
  vorschau,
  ersetztePosten,
  neuePosten,
  erkannteRolle,
  ...kopf
}: FormularSeiteKopf & {
  aktion: Aktion;
  versteckt: Record<string, string>;
  vorschau: ReactNode;
  /** Posten aus diesem Dokument, die ersetzt würden. */
  ersetztePosten: number;
  neuePosten: number;
  /** Bezeichnung der von der KI erkannten Rolle, wenn das Dokument noch keine hat. */
  erkannteRolle?: string;
}) {
  const rueckfrage = ersetztePosten > 0 && neuePosten > 0;
  return (
    <FormularSeite
      {...kopf}
      beschreibung="Nur diese Änderungen werden übernommen; Posten anderer Dokumente und von Hand angelegte bleiben."
      aktion={aktion}
      felder={[]}
      versteckt={versteckt}
      absenden="Übernehmen"
      vorspann={<FormularAbschnitt titel="Änderungen">{vorschau}</FormularAbschnitt>}
      zusatz={
        rueckfrage || erkannteRolle
          ? () => (
              <div className="flex flex-col gap-2">
                {rueckfrage && (
                  <label className="flex items-start gap-2 rounded-lg border border-warnung/40 bg-warnung-weich p-3 text-sm">
                    <input type="checkbox" name="postenErsetzen" className="mt-0.5 size-4 accent-akzent" />
                    <span>
                      Die {ersetztePosten} Posten aus diesem Dokument durch die {neuePosten} vorgeschlagenen ersetzen.
                    </span>
                  </label>
                )}
                {erkannteRolle && (
                  <label className="flex items-start gap-2 rounded-lg border border-rand p-3 text-sm">
                    <input type="checkbox" name="rolleSetzen" className="mt-0.5 size-4 accent-akzent" />
                    <span>Rolle „{erkannteRolle}“ am Dokument setzen (von der KI erkannt).</span>
                  </label>
                )}
              </div>
            )
          : undefined
      }
    />
  );
}
