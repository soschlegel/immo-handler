"use client";

import { AlertTriangle } from "lucide-react";
import { useEffect } from "react";
import { Button } from "./button";

/**
 * Inhalt der Fehlerseiten (`error.tsx`): ruhiger deutscher Text ohne technische Einzelheiten und „Erneut versuchen“
 * (lädt den Abschnitt neu). Die Ursache steht nur in der Browser-Konsole und im Server-Log.
 */
export function FehlerSeite({ fehler, erneut }: { fehler: unknown; erneut: () => void }) {
  useEffect(() => {
    console.error(fehler);
  }, [fehler]);
  return (
    <div role="alert" className="mx-auto flex max-w-md flex-col items-center px-6 py-16 text-center">
      <div className="mb-4 flex size-11 items-center justify-center rounded-full bg-fehler-weich text-fehler">
        <AlertTriangle className="size-5" aria-hidden />
      </div>
      <h1 className="text-lg font-semibold tracking-tight">Das hat nicht geklappt</h1>
      <p className="mt-1 text-sm text-gedaempft">
        Die Seite ließ sich gerade nicht laden. Bitte erneut versuchen; bleibt der Fehler, später noch einmal.
      </p>
      <Button className="mt-5" onClick={() => erneut()}>
        Erneut versuchen
      </Button>
    </div>
  );
}
