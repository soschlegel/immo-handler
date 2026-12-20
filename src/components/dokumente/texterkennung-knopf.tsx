"use client";

import { ScanText } from "lucide-react";
import { startTransition, useActionState } from "react";
import { START, type Aktion } from "@/components/formular/typen";
import { Button } from "@/components/ui/button";

/** „Texterkennung starten“ bzw. „erneut starten“ an einem Dokument; Fehler des Dienstes erscheinen darunter. */
export function TexterkennungKnopf({ aktion, id, erneut }: { aktion: Aktion; id: string; erneut: boolean }) {
  const [zustand, ausloesen, sendet] = useActionState(aktion, START);
  return (
    <div className="flex flex-col items-start gap-1.5">
      <Button
        variante="sekundaer"
        groesse="klein"
        disabled={sendet}
        onClick={() => {
          const daten = new FormData();
          daten.set("id", id);
          startTransition(() => ausloesen(daten));
        }}
      >
        <ScanText aria-hidden />
        {sendet ? "Wird gestartet …" : erneut ? "Texterkennung erneut starten" : "Texterkennung starten"}
      </Button>
      {zustand.status === "fehler" && (
        <p role="alert" className="text-xs font-medium text-fehler">
          {zustand.meldung}
        </p>
      )}
    </div>
  );
}
