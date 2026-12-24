"use client";

import { Upload } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { DateiOderFotos } from "@/components/dokumente/datei-oder-fotos";
import { Formularfeld } from "@/components/ui/formularfeld";
import { MAX_DATEIEN_JE_TEILEN } from "@/lib/eingang";
import { MAX_FOTOS } from "@/lib/fotos-dokument";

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
        beschreibung="Später einem Wohnobjekt, einer Einheit, einem Mietverhältnis oder einer Abrechnung zuordnen."
        className="max-h-[calc(100dvh-2rem)] max-w-lg overflow-y-auto"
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
            hinweis={`PDF, JPEG, PNG, WebP, TIFF oder Text, je höchstens 25 MB, bis zu ${MAX_DATEIEN_JE_TEILEN} auf einmal (als ein PDF bis zu ${MAX_FOTOS} Fotos)`}
          >
            <DateiOderFotos name="dateien" required wahlFeld="zusammen" />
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
