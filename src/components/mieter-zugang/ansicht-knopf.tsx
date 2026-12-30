"use client";

// „Mieterbereich ansehen“ (Paket „mieteradresse“): erzeugt den einmaligen Link und zeigt ihn als gewöhnlichen Verweis in einem neuen Fenster.
// Kein `window.open` nach dem Warten auf den Server, das sperren Browser als Popup.

import { ExternalLink, Eye } from "lucide-react";
import { startTransition, useActionState, useState } from "react";
import { erzeugeAnsichtAktion, type AnsichtErgebnis } from "@/app/(app)/mietverhaeltnisse/zugang-aktionen";
import { START } from "@/components/formular/typen";
import { Button, buttonKlassen } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Meldung } from "@/components/ui/meldung";
import { formatiereZeitpunkt } from "@/lib/datum";
import { ANSICHT_MINUTEN } from "@/lib/mieteransicht";

export function AnsichtKnopf({ mieterId, name }: { mieterId: string; name: string }) {
  const [zustand, ausloesen, laeuft] = useActionState<AnsichtErgebnis, FormData>(erzeugeAnsichtAktion, START);
  const [geschlossen, setGeschlossen] = useState<AnsichtErgebnis | null>(null);
  return (
    <div className="mt-1 text-xs">
      <form
        method="post"
        onSubmit={(e) => {
          e.preventDefault();
          const daten = new FormData(e.currentTarget);
          startTransition(() => ausloesen(daten));
        }}
      >
        <input type="hidden" name="mieterId" value={mieterId} />
        <Button type="submit" variante="geist" groesse="klein" disabled={laeuft} aria-label={`Mieterbereich von ${name} ansehen`}>
          <Eye aria-hidden />
          {laeuft ? "Bitte warten …" : "Mieterbereich ansehen"}
        </Button>
      </form>
      {zustand.status === "fehler" && <Meldung className="mt-2 w-full">{zustand.meldung}</Meldung>}
      <Dialog offen={zustand.status === "ansicht" && geschlossen !== zustand} onSchliessen={() => setGeschlossen(zustand)} titel="Mieterbereich ansehen" beschreibung={`Bereich von ${name}, nur zum Lesen`}>
        {zustand.status === "ansicht" && (
          <div className="flex flex-col gap-4 text-sm">
            <p>
              Der Link führt auf die Mieter-Adresse. Er gilt bis {formatiereZeitpunkt(zustand.laeuftAbAm)} Uhr und funktioniert einmal. Die Ansicht endet {ANSICHT_MINUTEN} Minuten nach dem Öffnen. Beides steht im AuditLog.
            </p>
            <div className="flex justify-end">
              <a href={zustand.url} target="_blank" rel="noopener noreferrer" className={buttonKlassen("primaer")} onClick={() => setGeschlossen(zustand)}>
                <ExternalLink aria-hidden />
                In neuem Fenster öffnen
              </a>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
