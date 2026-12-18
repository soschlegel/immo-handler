"use client";

import { RefreshCw } from "lucide-react";
import { startTransition, useActionState } from "react";
import { stosseGmailAbrufAnAktion } from "@/app/(app)/einstellungen/aktionen";
import { START } from "@/components/formular/typen";
import { Button } from "@/components/ui/button";

/** „Jetzt abrufen“: legt einen Abruf-Job an (der Worker holt die Mails). */
export function GmailAbrufKnopf({ id, deaktiviert }: { id: string; deaktiviert?: boolean }) {
  const [zustand, ausloesen, laeuft] = useActionState(stosseGmailAbrufAnAktion, START);
  return (
    <div className="flex flex-col items-start gap-1.5">
      <Button
        variante="sekundaer"
        groesse="klein"
        disabled={laeuft || deaktiviert}
        onClick={() => {
          const daten = new FormData();
          daten.set("id", id);
          startTransition(() => ausloesen(daten));
        }}
      >
        <RefreshCw aria-hidden />
        Jetzt abrufen
      </Button>
      {zustand.status === "fehler" && (
        <p role="alert" className="text-xs font-medium text-fehler">
          {zustand.meldung}
        </p>
      )}
      {zustand.status === "ok" && (
        <p role="status" className="text-xs text-gedaempft">
          Abruf eingeplant; der Worker holt die Mails gleich.
        </p>
      )}
    </div>
  );
}
