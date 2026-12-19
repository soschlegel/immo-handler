"use client";

// Status einer Aufgabe direkt in der Zeile wechseln: Auswahl, die beim Ändern sofort speichert (mit base_version).
// Bei Fehlern (z. B. inzwischen geändert) erscheint die Meldung darunter, die Auswahl springt zurück.

import { startTransition, useActionState, useState } from "react";
import { setzeAufgabenStatusAktion } from "@/app/(app)/aufgaben/aktionen";
import { START } from "@/components/formular/typen";
import { cn } from "@/lib/cn";
import { STATUS_OPTIONEN } from "./felder";

/** Die Liste setzt `key` auf Id und Version, damit nach dem Neuladen der gespeicherte Status gilt. */
export function StatusAuswahl({ id, version, status, titel }: { id: string; version: number; status: string; titel: string }) {
  const [zustand, ausloesen, laeuft] = useActionState(setzeAufgabenStatusAktion, START);
  const [wert, setWert] = useState(status);
  // Nach einem Fehler zurück auf den gespeicherten Status (Anpassung beim Rendern statt Effekt).
  const [gesehen, setGesehen] = useState(zustand);
  if (zustand !== gesehen) {
    setGesehen(zustand);
    if (zustand.status === "fehler") setWert(status);
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <select
        aria-label={`Status von „${titel}“`}
        value={wert}
        disabled={laeuft}
        onChange={(e) => {
          setWert(e.target.value);
          const daten = new FormData();
          daten.set("id", id);
          daten.set("baseVersion", String(version));
          daten.set("status", e.target.value);
          startTransition(() => ausloesen(daten));
        }}
        className={cn(
          "h-8 rounded-lg border border-rand bg-flaeche px-2 text-sm text-text shadow-karte",
          "focus-visible:border-akzent focus-visible:outline-none disabled:opacity-60",
        )}
      >
        {STATUS_OPTIONEN.map((o) => (
          <option key={o.wert} value={o.wert}>
            {o.text}
          </option>
        ))}
      </select>
      {zustand.status === "fehler" && (
        <p role="alert" className="max-w-48 text-xs font-medium text-fehler">
          {zustand.meldung}
        </p>
      )}
    </div>
  );
}
