"use client";

import { useId } from "react";
import { FormularDialog } from "@/components/formular/formular-dialog";
import type { Aktion, FeldDefinition } from "@/components/formular/typen";
import { Formularfeld } from "@/components/ui/formularfeld";
import { FELD_KLASSEN } from "@/components/ui/felder";
import { cn } from "@/lib/cn";
import { UPLOAD_ACCEPT } from "@/lib/dateitypen";

export function DateiFeld({ fehler }: { fehler: Record<string, string> }) {
  const id = useId();
  return (
    <>
      <Formularfeld
        id={id}
        beschriftung="Datei"
        pflicht
        hinweis="PDF, JPEG, PNG, WebP, TIFF oder Text, höchstens 25 MB"
        fehler={fehler.datei}
      >
        <input
          type="file"
          name="datei"
          accept={UPLOAD_ACCEPT}
          className={cn(
            FELD_KLASSEN,
            "h-auto py-2 file:mr-3 file:rounded-md file:border-0 file:bg-flaeche-2 file:px-3 file:py-1 file:text-sm file:font-medium file:text-text",
          )}
        />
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
 * Knopf „Dokument hochladen“ mit Dialog; der Ort steckt in `ort` („art:id“). Mit `kategorie` ist die Kategorie fest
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
