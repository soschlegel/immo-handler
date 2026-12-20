"use client";

import { ScanText } from "lucide-react";
import { startTransition, useActionState } from "react";
import { starteTexterkennungNachlaufAktion } from "@/app/(app)/einstellungen/aktionen";
import { START } from "@/components/formular/typen";
import { Button } from "@/components/ui/button";

/** Knopf für den Nachlauf der Texterkennung (Einstellungen › Automatik). */
export function NachlaufKnopf({ anzahl, verfuegbar }: { anzahl: number; verfuegbar: boolean }) {
  const [zustand, ausloesen, sendet] = useActionState(starteTexterkennungNachlaufAktion, START);
  return (
    <div className="flex flex-col items-start gap-1.5">
      <Button
        variante={anzahl > 0 ? "primaer" : "sekundaer"}
        groesse="klein"
        disabled={!verfuegbar || anzahl === 0 || sendet}
        onClick={() => startTransition(() => ausloesen())}
      >
        <ScanText aria-hidden />
        {sendet
          ? "Wird vorgemerkt …"
          : anzahl > 0
            ? `Texterkennung für ${anzahl.toLocaleString("de-DE")} ${anzahl === 1 ? "Dokument" : "Dokumente"} starten`
            : "Nichts nachzuholen"}
      </Button>
      {zustand.status === "ok" && <p className="text-xs text-gedaempft">Vorgemerkt. Der Worker arbeitet die Dokumente nacheinander ab.</p>}
      {zustand.status === "fehler" && (
        <p role="alert" className="text-xs font-medium text-fehler">
          {zustand.meldung}
        </p>
      )}
    </div>
  );
}
