"use client";

// Paket „beleg“: Beleg im Buchungsdialog – ein vorhandenes Dokument wählen oder eine Datei hochladen. Am Handy bietet das
// Dateifeld (ohne `capture`, wie bei den Fotos im Exposé) Kamera und Dateien an. Mit Datei gilt die Auswahl nicht: Die
// Datei wird beim Speichern als Dokument am Ort der Buchung abgelegt und verknüpft (Dienst `beleg-buchung.ts`).
// Im Eingang („Als Beleg buchen“) steht statt beidem die Datei des Eintrags fest.

import { FileText } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { DateiOderFotos } from "@/components/dokumente/datei-oder-fotos";
import { Dokumentauswahl } from "@/components/ui/dokumentauswahl";
import { Formularfeld } from "@/components/ui/formularfeld";
import type { BelegWahl } from "./felder";

export function BelegFeld({
  id,
  belege,
  jahr,
  ortSchluessel,
  startId,
  fehler,
  fokus = false,
  festeDatei,
  zusatz,
}: {
  id: string;
  /** Dokumente am gewählten Ort; null, solange kein Ort gewählt ist */
  belege: BelegWahl | null;
  /** Jahr der Buchung: Rechnungen aus diesem Jahr stehen in der Auswahl oben */
  jahr?: number;
  /** Wechsel des Orts setzt die Auswahl zurück */
  ortSchluessel: string;
  startId?: string;
  fehler: Record<string, string>;
  /** Dialog direkt am Beleg öffnen („Beleg hinzufügen“ in der Liste) */
  fokus?: boolean;
  /** Dateiname des Eingangs-Eintrags: Beleg steht fest */
  festeDatei?: string;
  /** unter dem festen Beleg */
  zusatz?: ReactNode;
}) {
  const bereich = useRef<HTMLDivElement>(null);
  const [mitDatei, setMitDatei] = useState(false);

  useEffect(() => {
    if (!fokus) return;
    bereich.current?.scrollIntoView({ block: "center" });
    bereich.current?.querySelector<HTMLInputElement>("input[type='file']")?.focus();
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
        {zusatz}
      </div>
    );
  }

  return (
    <div ref={bereich} className="flex flex-col gap-3 sm:col-span-2" data-testid="beleg-feld">
      <Formularfeld
        id={`${id}-dokumentId`}
        beschriftung="Beleg"
        hinweis={belege ? (mitDatei ? "Statt eines vorhandenen Dokuments gilt die Datei unten." : undefined) : "Erst einen Ort wählen."}
        fehler={fehler.dokumentId}
      >
        <Dokumentauswahl
          name="dokumentId"
          dokumente={belege?.dokumente ?? []}
          quelle={belege?.quelle}
          mehr={belege?.mehr}
          verwendung="buchungsbeleg"
          kontext={{ jahr }}
          titel="Beleg wählen"
          leer={!belege || belege.dokumente.length || belege.mehr ? "kein Beleg" : "keine Dokumente an diesem Ort"}
          defaultValue={startId}
          disabled={mitDatei || !belege}
          onNeu={() => bereich.current?.querySelector<HTMLInputElement>("input[type='file']")?.click()}
          key={`beleg-${ortSchluessel}`}
        />
      </Formularfeld>
      <Formularfeld
        id={`${id}-belegDatei`}
        beschriftung="Oder neuen Beleg hochladen"
        hinweis={
          mitDatei
            ? "Wird beim Speichern als Dokument (Rechnung) an diesem Ort abgelegt und verknüpft."
            : "PDF oder Fotos (am Handy auch mit der Kamera), höchstens 25 MB. Mehrere Fotos werden ein PDF."
        }
        fehler={fehler.belegDatei}
      >
        <DateiOderFotos name="belegDatei" onAnzahl={(n) => setMitDatei(n > 0)} />
      </Formularfeld>
    </div>
  );
}
