"use client";

// Paket „beleg“: Beleg im Buchungsdialog – ein vorhandenes Dokument wählen oder eine Datei hochladen. Am Handy bietet das
// Dateifeld (ohne `capture`, wie bei den Fotos im Exposé) Kamera und Dateien an. Mit Datei gilt die Auswahl nicht: Die
// Datei wird beim Speichern als Dokument am Ort der Buchung abgelegt und verknüpft (Dienst `beleg-buchung.ts`).
// Im Eingang („Als Beleg buchen“) steht statt beidem die Datei des Eintrags fest.

import { FileText, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Auswahl } from "@/components/ui/auswahl";
import { Button } from "@/components/ui/button";
import { FELD_KLASSEN } from "@/components/ui/felder";
import { Formularfeld } from "@/components/ui/formularfeld";
import { cn } from "@/lib/cn";
import { UPLOAD_ACCEPT } from "@/lib/dateitypen";

export function BelegFeld({
  id,
  belege,
  ortGewaehlt,
  ortSchluessel,
  startId,
  fehler,
  fokus = false,
  festeDatei,
}: {
  id: string;
  belege: { id: string; text: string }[];
  ortGewaehlt: boolean;
  /** Wechsel des Orts setzt die Auswahl zurück */
  ortSchluessel: string;
  startId?: string;
  fehler: Record<string, string>;
  /** Dialog direkt am Beleg öffnen („Beleg hinzufügen“ in der Liste) */
  fokus?: boolean;
  /** Dateiname des Eingangs-Eintrags: Beleg steht fest */
  festeDatei?: string;
}) {
  const bereich = useRef<HTMLDivElement>(null);
  const dateiFeld = useRef<HTMLInputElement>(null);
  const [dateiName, setDateiName] = useState("");

  useEffect(() => {
    if (!fokus) return;
    bereich.current?.scrollIntoView({ block: "center" });
    dateiFeld.current?.focus();
  }, [fokus]);

  if (festeDatei) {
    return (
      <div className="flex flex-col gap-1.5 sm:col-span-2">
        <span className="text-sm font-medium text-text">Beleg</span>
        <p className="flex min-w-0 items-start gap-2 rounded-lg border border-rand bg-flaeche-2 px-3 py-2 text-sm">
          <FileText className="mt-0.5 size-4 shrink-0 text-gedaempft" aria-hidden />
          <span className="min-w-0">
            <span className="block font-medium break-words">{festeDatei}</span>
            <span className="block text-xs text-gedaempft">wird als Dokument (Rechnung) am gewählten Ort abgelegt und verknüpft</span>
          </span>
        </p>
      </div>
    );
  }

  return (
    <div ref={bereich} className="flex flex-col gap-3 sm:col-span-2" data-testid="beleg-feld">
      <Formularfeld
        id={`${id}-dokumentId`}
        beschriftung="Beleg"
        hinweis={ortGewaehlt ? (dateiName ? "Statt eines vorhandenen Dokuments gilt die Datei unten." : undefined) : "Erst einen Ort wählen."}
        fehler={fehler.dokumentId}
      >
        <Auswahl
          name="dokumentId"
          optionen={belege.map((b) => ({ wert: b.id, text: b.text }))}
          leer={belege.length ? "kein Beleg" : "keine Dokumente an diesem Ort"}
          defaultValue={startId}
          disabled={!!dateiName}
          key={`beleg-${ortSchluessel}`}
        />
      </Formularfeld>
      <Formularfeld
        id={`${id}-belegDatei`}
        beschriftung="Oder neuen Beleg hochladen"
        hinweis={
          dateiName
            ? "Wird beim Speichern als Dokument (Rechnung) an diesem Ort abgelegt und verknüpft."
            : "PDF oder Foto (am Handy auch mit der Kamera), höchstens 25 MB"
        }
        fehler={fehler.belegDatei}
      >
        <input
          ref={dateiFeld}
          type="file"
          name="belegDatei"
          accept={UPLOAD_ACCEPT}
          onChange={(e) => setDateiName(e.target.files?.[0]?.name ?? "")}
          className={cn(
            FELD_KLASSEN,
            "h-auto min-w-0 py-2 file:mr-3 file:rounded-md file:border-0 file:bg-flaeche-2 file:px-3 file:py-1 file:text-sm file:font-medium file:text-text",
          )}
        />
      </Formularfeld>
      {dateiName && (
        <Button
          variante="geist"
          groesse="klein"
          className="self-start"
          onClick={() => {
            if (dateiFeld.current) dateiFeld.current.value = "";
            setDateiName("");
          }}
        >
          <X aria-hidden />
          Datei wieder entfernen
        </Button>
      )}
    </div>
  );
}
