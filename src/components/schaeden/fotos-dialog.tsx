"use client";

import { FormularDialog } from "@/components/formular/formular-dialog";
import type { Aktion } from "@/components/formular/typen";
import { Formularfeld } from "@/components/ui/formularfeld";
import { useId } from "react";
import { FotosFeld } from "./fotos-feld";

/** Fotos an einem Schaden ergänzen (Verwaltung). */
export function FotosDialog({ schadenId, max, aktion }: { schadenId: string; max: number; aktion: Aktion }) {
  const id = useId();
  return (
    <FormularDialog
      adresse="schadenfotos-neu"
      mindestens="mittel"
      knopf="Fotos hinzufügen"
      icon="plus"
      titel="Fotos hinzufügen"
      beschreibung="Jedes Foto bleibt einzeln. Ort und Gerät der Aufnahme werden entfernt."
      aktion={aktion}
      felder={[]}
      versteckt={{ id: schadenId }}
      absenden="Hochladen"
      zusatz={(fehler) => (
        <Formularfeld id={id} beschriftung="Fotos" pflicht fehler={fehler.fotos}>
          <FotosFeld name="fotos" max={max} />
        </Formularfeld>
      )}
    />
  );
}
