"use client";

import { useId } from "react";
import { FormularDialog } from "@/components/formular/formular-dialog";
import type { Aktion, FeldDefinition } from "@/components/formular/typen";
import { Formularfeld } from "@/components/ui/formularfeld";
import { formularName } from "@/lib/formular/adresse";
import { DateiOderFotos } from "./datei-oder-fotos";

function DateiFeld({ fehler }: { fehler: Record<string, string> }) {
  const id = useId();
  return (
    <>
      <Formularfeld
        id={id}
        beschriftung="Datei"
        pflicht
        hinweis="PDF, JPEG, PNG, WebP, TIFF oder Text, höchstens 25 MB. Mehrere Fotos werden ein PDF."
        fehler={fehler.datei}
      >
        <DateiOderFotos name="datei" ohneBlatt={{ feld: "kategorie", wert: "FOTO" }} />
      </Formularfeld>
      {fehler.ort && (
        <p role="alert" className="text-xs font-medium text-fehler">
          {fehler.ort}
        </p>
      )}
    </>
  );
}

/**
 * Knopf „Dokument hochladen“ (Detailfeld: Mit mehreren Fotos kommt je Foto eine Zeile dazu); der Ort steckt in `ort` („art:id“). Mit `kategorie` ist die Kategorie fest
 * (Paket „kauf2“: Verkaufs-Exposé, Mietspiegel) und gehört nicht in `felder`.
 */
export function UploadDialog({
  aktion,
  felder,
  ort,
  beschreibung,
  kategorie,
  knopf = "Hochladen",
  titel = "Dokument hochladen",
}: {
  aktion: Aktion;
  felder: FeldDefinition[];
  ort: string;
  beschreibung?: string;
  kategorie?: string;
  knopf?: string;
  titel?: string;
}) {
  return (
    <FormularDialog
      adresse={formularName(kategorie ? `dokument-${kategorie.toLowerCase()}` : "dokument")}
      mindestens="mittel"
      knopf={knopf}
      icon="plus"
      titel={titel}
      beschreibung={beschreibung}
      aktion={aktion}
      felder={felder}
      versteckt={kategorie ? { ort, kategorie } : { ort }}
      absenden="Hochladen"
      zusatz={(fehler) => <DateiFeld fehler={fehler} />}
    />
  );
}
