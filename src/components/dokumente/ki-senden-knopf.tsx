"use client";

import { Sparkles } from "lucide-react";
import { startTransition, useActionState } from "react";
import { START, type Aktion } from "@/components/formular/typen";
import { Button } from "@/components/ui/button";

/**
 * „An die KI senden“. Ohne eingerichtete KI deaktiviert mit Hinweis; Fehler des Dienstes erscheinen darunter.
 */
export function KiSendenKnopf({
  aktion,
  id,
  verfuegbar,
  laeuft,
  erneut,
}: {
  aktion: Aktion;
  id: string;
  verfuegbar: boolean;
  laeuft: boolean;
  erneut?: boolean;
}) {
  const [zustand, ausloesen, sendet] = useActionState(aktion, START);
  return (
    <div className="flex flex-col items-start gap-1.5">
      <Button
        variante="sekundaer"
        groesse="klein"
        disabled={!verfuegbar || laeuft || sendet}
        onClick={() => {
          const daten = new FormData();
          daten.set("id", id);
          startTransition(() => ausloesen(daten));
        }}
      >
        <Sparkles aria-hidden />
        {sendet ? "Wird gesendet …" : laeuft ? "Auswertung läuft …" : erneut ? "Erneut an die KI senden" : "An die KI senden"}
      </Button>
      {!verfuegbar && (
        <p className="text-xs text-gedaempft">
          Keine KI eingerichtet. Ein Administrator kann sie unter Einstellungen › Automatik › KI einrichten.
        </p>
      )}
      {zustand.status === "fehler" && (
        <p role="alert" className="text-xs font-medium text-fehler">
          {zustand.meldung}
        </p>
      )}
    </div>
  );
}
