"use client";

import { Upload } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FELD_KLASSEN } from "@/components/ui/felder";
import { Formularfeld } from "@/components/ui/formularfeld";
import { cn } from "@/lib/cn";
import { MAX_DATEIEN_JE_TEILEN } from "@/lib/eingang";

/**
 * „Dateien in den Eingang legen“: gewöhnliches Formular an dasselbe Ziel wie das Teilen-Menü (/api/teilen), damit
 * der Eingang auch ohne Android nutzbar ist. Die Antwort leitet auf /eingang mit einer Meldung zurück.
 */
export function HochladenDialog() {
  const [offen, setOffen] = useState(false);
  const [sendet, setSendet] = useState(false);
  const id = useId();
  return (
    <>
      <Button groesse="klein" onClick={() => setOffen(true)}>
        <Upload aria-hidden />
        Dateien in den Eingang legen
      </Button>
      <Dialog
        offen={offen}
        onSchliessen={() => setOffen(false)}
        titel="Dateien in den Eingang legen"
        beschreibung="Später einem Wohnobjekt, einer Wohnung, einem Mietverhältnis oder einer Abrechnung zuordnen."
        className="max-w-lg"
      >
        <form
          method="post"
          action="/api/teilen"
          encType="multipart/form-data"
          className="flex flex-col gap-4"
          onSubmit={() => setSendet(true)}
        >
          <Formularfeld
            id={id}
            beschriftung="Dateien"
            pflicht
            hinweis={`PDF, JPEG, PNG, WebP oder Text, je höchstens 25 MB, bis zu ${MAX_DATEIEN_JE_TEILEN} auf einmal`}
          >
            <input
              type="file"
              name="dateien"
              multiple
              required
              accept=".pdf,.jpg,.jpeg,.png,.webp,.txt,application/pdf,image/jpeg,image/png,image/webp,text/plain"
              className={cn(
                FELD_KLASSEN,
                "h-auto py-2 file:mr-3 file:rounded-md file:border-0 file:bg-flaeche-2 file:px-3 file:py-1 file:text-sm file:font-medium file:text-text",
              )}
            />
          </Formularfeld>
          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <Button variante="sekundaer" onClick={() => setOffen(false)} disabled={sendet}>
              Abbrechen
            </Button>
            <Button type="submit" disabled={sendet}>
              {sendet ? "Bitte warten …" : "In den Eingang legen"}
            </Button>
          </div>
        </form>
      </Dialog>
    </>
  );
}
