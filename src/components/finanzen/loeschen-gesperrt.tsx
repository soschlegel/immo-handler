"use client";

// Paket „sperre“: statt „Löschen“ bei einer gebundenen Buchung (versendete Nebenkostenabrechnung, Verteilung mit
// abgelaufenem Jahr) ein Knopf mit Schloss, der Grund und Weg erklärt. Regeln in `src/lib/buchung-sperre.ts`.

import { Lock } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button, buttonKlassen } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

export function LoeschenGesperrt({ knopf, meldung, href }: { knopf: string; meldung: string; href: string | null }) {
  const [offen, setOffen] = useState(false);
  return (
    <>
      <Button variante="geist" groesse="icon" aria-label={`${knopf} – gesperrt`} title={meldung} onClick={() => setOffen(true)} data-loeschen-gesperrt>
        <Lock aria-hidden />
      </Button>
      <Dialog
        offen={offen}
        onSchliessen={() => setOffen(false)}
        titel="Buchung lässt sich nicht löschen"
        className="max-w-md"
        aktionen={
          <>
            {href && (
              <Link href={href} className={buttonKlassen("sekundaer")}>
                Zur Abrechnung
              </Link>
            )}
            <Button variante="primaer" onClick={() => setOffen(false)}>
              Verstanden
            </Button>
          </>
        }
      >
        <p className="text-sm" data-sperre-grund>
          {meldung}
        </p>
        <p className="mt-2 text-sm text-gedaempft">Beschreibung und Beleg lassen sich weiter bearbeiten.</p>
      </Dialog>
    </>
  );
}
