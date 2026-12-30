"use client";

// Knopf einer gesperrten Aktion (Projektregel „Sperren erklären“): bleibt an seinem Platz, trägt ein Schloss und nennt im
// Dialog Grund und Weg. Genutzt für gebundene Buchungen, feste Abrechnungen und Hauskosten (Pakete „sperre“, „sperre2“).

import { Lock } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button, buttonKlassen, type ButtonVariante } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { NACHHOLEN } from "@/components/ui/nachholen";

/** Art der Aktion für den Seitenkopf (src/lib/kopf-aktionen.ts) */
const AKTION: Partial<Record<string, string>> = { Bearbeiten: "bearbeiten", Löschen: "loeschen" };

export function GesperrtKnopf({
  knopf,
  nurIcon = false,
  variante = "sekundaer",
  titel,
  meldung,
  zusatz,
  href,
  hrefText = "Zur Abrechnung",
}: {
  /** Beschriftung der gesperrten Aktion, z. B. „Bearbeiten“ (für Vorleseprogramme mit „– gesperrt“) */
  knopf: string;
  nurIcon?: boolean;
  variante?: ButtonVariante;
  /** Titel des Dialogs, z. B. „Abrechnung lässt sich nicht bearbeiten“ */
  titel: string;
  meldung: string;
  /** Was weiterhin geht */
  zusatz?: string;
  href?: string | null;
  hrefText?: string;
}) {
  const [offen, setOffen] = useState(false);
  return (
    <>
      <Button {...NACHHOLEN} variante={variante} groesse={nurIcon ? "icon" : "klein"} aria-label={`${knopf} – gesperrt`} title={meldung} onClick={() => setOffen(true)} data-gesperrt data-menue={nurIcon ? "Löschen" : knopf} data-aktion={AKTION[knopf]}>
        <Lock aria-hidden />
        {!nurIcon && knopf}
      </Button>
      <Dialog
        offen={offen}
        onSchliessen={() => setOffen(false)}
        titel={titel}
        className="max-w-md"
        aktionen={
          <>
            {href && (
              <Link href={href} className={buttonKlassen("sekundaer")}>
                {hrefText}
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
        {zusatz && <p className="mt-2 text-sm text-gedaempft">{zusatz}</p>}
      </Dialog>
    </>
  );
}
