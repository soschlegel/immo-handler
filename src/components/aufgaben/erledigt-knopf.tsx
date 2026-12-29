"use client";

// „Erledigt“ mit einem Klick (Paket „startseite“): derselbe Statuswechsel wie in der Aufgabenliste (mit Version), danach unten „Rückgängig machen“
// auf den Status davor.

import { Check } from "lucide-react";
import { startTransition, useActionState } from "react";
import { setzeAufgabenStatusAktion } from "@/app/(app)/aufgaben/aktionen";
import { START, type AktionsErgebnis } from "@/components/formular/typen";
import { Button } from "@/components/ui/button";
import { zeigeRueckmeldung } from "@/components/ui/rueckmeldung";
import { cn } from "@/lib/cn";

export interface ErledigbareAufgabe {
  id: string;
  version: number;
  status: string;
  titel: string;
}

function daten(a: ErledigbareAufgabe, version: number, status: string): FormData {
  const f = new FormData();
  f.set("id", a.id);
  f.set("baseVersion", String(version));
  f.set("status", status);
  return f;
}

async function erledige(vorher: AktionsErgebnis, a: ErledigbareAufgabe): Promise<AktionsErgebnis> {
  const e = await setzeAufgabenStatusAktion(vorher, daten(a, a.version, "ERLEDIGT"));
  if (e.status !== "ok") return e;
  zeigeRueckmeldung("Aufgabe erledigt", {
    aktion: {
      text: "Rückgängig machen",
      ausfuehren: async () => {
        // Der Statuswechsel hat die Version um eins erhöht; hat inzwischen jemand anderes geändert, lehnt der Dienst ab.
        const z = await setzeAufgabenStatusAktion(START, daten(a, a.version + 1, a.status));
        zeigeRueckmeldung(z.status === "ok" ? "Wieder offen" : z.status === "fehler" ? z.meldung : "Das hat nicht geklappt. Bitte erneut versuchen.");
      },
    },
  });
  return e;
}

export function ErledigtKnopf({ aufgabe, className }: { aufgabe: ErledigbareAufgabe; className?: string }) {
  const [zustand, ausloesen, laeuft] = useActionState(erledige, START);
  return (
    <div className={cn("flex flex-col items-end gap-1", className)}>
      <Button groesse="normal" variante="sekundaer" disabled={laeuft} aria-label={`Aufgabe „${aufgabe.titel}“ als erledigt markieren`} onClick={() => startTransition(() => ausloesen(aufgabe))}>
        <Check aria-hidden />
        Erledigt
      </Button>
      {zustand.status === "fehler" && (
        <p role="alert" className="max-w-56 text-right text-xs font-medium text-fehler">
          {zustand.meldung}
        </p>
      )}
    </div>
  );
}
