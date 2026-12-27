"use client";

// „Per E-Mail senden“ als Symbol (Paket „pdfversand“): in der Dokumentenliste und im Kopf der Dateiansicht, wo für Text und Fehlermeldung kein
// Platz ist. Öffnet einen Entwurf; geht das nicht (z. B. kein Versandweg), steht der Grund in einem Dialog.

import { Mail } from "lucide-react";
import { startTransition, useActionState, useState } from "react";
import { entwirfDokumentMailAktion, entwirfInteressentMailAktion } from "@/app/(app)/postfach/gesendet/aktionen";
import { START, type AktionsErgebnis } from "@/components/formular/typen";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { cn } from "@/lib/cn";

type Ziel = { dokumentId: string } | { interessentId: string; schreibenId: string };

export function MailSymbolKnopf({ ziel, name, mitText = false }: { ziel: Ziel; /** für Vorleseprogramme */ name: string; /** Text ab Tablet-Breite */ mitText?: boolean }) {
  const [offen, setOffen] = useState(false);
  const [zustand, ausloesen, laeuft] = useActionState(async (vorher: AktionsErgebnis, daten: FormData) => {
    const r = await ("dokumentId" in ziel ? entwirfDokumentMailAktion : entwirfInteressentMailAktion)(vorher, daten);
    if (r.status === "fehler") setOffen(true);
    return r;
  }, START);
  return (
    <>
      <button
        type="button"
        aria-label={name}
        title="Per E-Mail senden"
        disabled={laeuft}
        onClick={() => {
          const daten = new FormData();
          for (const [k, v] of Object.entries(ziel)) daten.set(k, v);
          startTransition(() => ausloesen(daten));
        }}
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-lg disabled:opacity-60",
          mitText ? "min-h-11 min-w-11 gap-2 border border-rand bg-flaeche text-sm font-medium hover:bg-flaeche-2 sm:px-4 [&_svg]:size-4" : "-my-2 size-11 text-gedaempft hover:bg-flaeche-2 hover:text-text [&_svg]:size-4",
        )}
      >
        <Mail aria-hidden />
        {mitText && <span className="max-sm:sr-only">{laeuft ? "Wird geöffnet …" : "Per E-Mail"}</span>}
      </button>
      <Dialog
        offen={offen}
        onSchliessen={() => setOffen(false)}
        titel="Per E-Mail senden geht hier nicht"
        className="max-w-md text-left"
        aktionen={
          <Button variante="primaer" onClick={() => setOffen(false)}>
            Verstanden
          </Button>
        }
      >
        <p className="text-sm whitespace-normal">{zustand.status === "fehler" ? zustand.meldung : ""}</p>
      </Dialog>
    </>
  );
}
