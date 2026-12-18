"use client";

import { useId } from "react";
import { FormularDialog } from "@/components/formular/formular-dialog";
import type { Aktion, FeldDefinition } from "@/components/formular/typen";
import { Formularfeld } from "@/components/ui/formularfeld";
import { FELD_KLASSEN } from "@/components/ui/felder";
import { cn } from "@/lib/cn";

function DateiFeld({ fehler }: { fehler: Record<string, string> }) {
  const id = useId();
  return (
    <>
      <Formularfeld
        id={id}
        beschriftung="Datei"
        pflicht
        hinweis="PDF, JPEG, PNG, WebP oder Text, höchstens 25 MB"
        fehler={fehler.datei}
      >
        <input
          type="file"
          name="datei"
          accept=".pdf,.jpg,.jpeg,.png,.webp,.txt,application/pdf,image/jpeg,image/png,image/webp,text/plain"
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

/** Knopf „Dokument hochladen“ mit Dialog; der Ort steckt in `ort` („art:id“). */
export function UploadDialog({
  aktion,
  felder,
  ort,
  beschreibung,
}: {
  aktion: Aktion;
  felder: FeldDefinition[];
  ort: string;
  beschreibung?: string;
}) {
  return (
    <FormularDialog
      knopf="Hochladen"
      icon="plus"
      titel="Dokument hochladen"
      beschreibung={beschreibung}
      aktion={aktion}
      felder={felder}
      versteckt={{ ort }}
      absenden="Hochladen"
      zusatz={(fehler) => <DateiFeld fehler={fehler} />}
    />
  );
}
