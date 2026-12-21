"use client";

// „Aus Exposé anlegen“ (Paket „kauf2“): neuer Kaufkandidat aus einer Datei oder einem Eintrag im Eingang; danach geht
// es zum Reiter „Exposé“, wo „Exposé auslesen“ die Angaben vorschlägt.

import { useId } from "react";
import { legeKandidatAusExposeAktion } from "@/app/(app)/kaufkandidaten/expose-aktionen";
import { FormularDialog } from "@/components/formular/formular-dialog";
import type { FeldDefinition } from "@/components/formular/typen";
import { FELD_KLASSEN } from "@/components/ui/felder";
import { Formularfeld } from "@/components/ui/formularfeld";
import { cn } from "@/lib/cn";
import { UPLOAD_ACCEPT } from "@/lib/dateitypen";

function Datei({ fehler }: { fehler?: string }) {
  const id = useId();
  return (
    <Formularfeld id={id} beschriftung="Exposé-Datei" hinweis="PDF, Bild oder Text, höchstens 25 MB – oder oben einen Eintrag aus dem Eingang wählen" fehler={fehler}>
      <input type="file" name="datei" accept={UPLOAD_ACCEPT} className={cn(FELD_KLASSEN, "h-auto py-2 file:mr-3 file:rounded-md file:border-0 file:bg-flaeche-2 file:px-3 file:py-1 file:text-sm file:font-medium file:text-text")} />
    </Formularfeld>
  );
}

export function AusExposeDialog({ eingang, eigentuemerFeld }: { eingang: { id: string; text: string }[]; eigentuemerFeld: FeldDefinition[] }) {
  const felder: FeldDefinition[] = [
    ...(eingang.length ? [{ name: "eingangId", beschriftung: "Aus dem Eingang", typ: "auswahl" as const, leer: "– keiner, Datei wählen –", optionen: eingang.map((e) => ({ wert: e.id, text: e.text })), breit: true }] : []),
    ...eigentuemerFeld,
  ];
  return (
    <FormularDialog
      knopf="Aus Exposé anlegen"
      icon="plus"
      titel="Kaufkandidat aus Exposé"
      beschreibung="Legt einen Kandidaten „Zu prüfen“ mit vorläufigen Angaben an und hängt das Exposé an. Danach „Exposé auslesen“: Die Angaben prüfen Sie Feld für Feld."
      aktion={legeKandidatAusExposeAktion}
      felder={felder}
      absenden="Anlegen"
      zusatz={(fehler) => <Datei fehler={fehler.datei} />}
    />
  );
}
