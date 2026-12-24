"use client";

import { Upload } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { DateiOderFotos } from "@/components/dokumente/datei-oder-fotos";
import { FormularFenster, useFormularFenster } from "@/components/formular/detailfeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { MAX_DATEIEN_JE_TEILEN } from "@/lib/eingang";
import { MAX_FOTOS } from "@/lib/fotos-dokument";

/**
 * „Dateien in den Eingang legen“: gewöhnliches Formular an dasselbe Ziel wie das Teilen-Menü (/api/teilen), damit
 * der Eingang auch ohne Android nutzbar ist. Die Antwort leitet auf /eingang mit einer Meldung zurück.
 */
export function HochladenDialog() {
  // Detailfeld: Mit mehreren Fotos kommt je Foto eine Zeile dazu.
  const fenster = useFormularFenster("eingang-neu");
  const [sendet, setSendet] = useState(false);
  const id = useId();
  return (
    <>
      <Button groesse="klein" {...fenster.knopf}>
        <Upload aria-hidden />
        Dateien in den Eingang legen
      </Button>
      <FormularFenster
        fenster={fenster}
        titel="Dateien in den Eingang legen"
        beschreibung="Später einem Wohnobjekt, einer Einheit, einem Mietverhältnis oder einer Abrechnung zuordnen."
      >
        <form
          method="post"
          action="/api/teilen"
          encType="multipart/form-data"
          className="flex flex-col gap-4"
          onSubmit={() => {
            // Das Abschicken lädt die Seite neu; die Rückfrage „Seite verlassen?“ gehört nicht dazu.
            fenster.gespeichert();
            setSendet(true);
          }}
        >
          <Formularfeld
            id={id}
            beschriftung="Dateien"
            pflicht
            hinweis={`PDF, JPEG, PNG, WebP, TIFF oder Text, je höchstens 25 MB, bis zu ${MAX_DATEIEN_JE_TEILEN} auf einmal (als ein PDF bis zu ${MAX_FOTOS} Fotos)`}
          >
            <DateiOderFotos name="dateien" required wahlFeld="zusammen" />
          </Formularfeld>
          <div className="formular-knoepfe flex flex-wrap justify-end gap-2 pt-1">
            <Button variante="sekundaer" onClick={fenster.schliessen} disabled={sendet}>
              Abbrechen
            </Button>
            <Button type="submit" disabled={sendet}>
              {sendet ? "Bitte warten …" : "In den Eingang legen"}
            </Button>
          </div>
        </form>
      </FormularFenster>
    </>
  );
}
