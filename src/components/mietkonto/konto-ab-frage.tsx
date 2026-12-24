"use client";

// Rückfrage „Mietkonto führen ab …“ im Formular „Mietverhältnis anlegen“ (Paket „einstieg2“): erscheint, sobald der
// Beginn vor dem Vormonat liegt (Regel 1 in src/lib/mietkonto/konto-ab.ts). Vorgabe: Erster des laufenden
// Monats, Alternative „ab Mietbeginn“; dazu optional ein Anfangsstand. Ohne Rückfrage schickt sie nichts mit.

import { useId, useState } from "react";
import { useFeldWert } from "@/components/formular/feld-wert";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { datumZuEingabe, formatiereDatum, heute as heuteBerechnen, leseDatum } from "@/lib/datum";
import { kontoAbFrageNoetig, kontoAbVorgabe } from "@/lib/mietkonto/konto-ab";

export function KontoAbFrage({ fehler }: { fehler: Record<string, string> }) {
  const [ref, beginnText] = useFeldWert<HTMLDivElement>("beginn");
  const [wahl, setWahl] = useState<"monat" | "beginn">("monat");
  const basis = useId();
  const heute = heuteBerechnen();
  const beginn = beginnText ? leseDatum(beginnText) : null;
  const zeigen = beginn !== null && kontoAbFrageNoetig(beginn, heute);
  const vorgabe = kontoAbVorgabe(heute);
  return (
    <div ref={ref} className="empty:hidden">
      {zeigen && (
        <fieldset className="flex flex-col gap-3 rounded-lg border border-rand bg-flaeche-2/40 p-3" data-konto-ab-frage>
          <legend className="px-1 text-sm font-medium">Mietkonto führen ab</legend>
          <p className="text-xs text-gedaempft">
            Der Beginn liegt vor dem Vormonat. Monate vor dem Startpunkt gelten als ausgeglichen: Sie erscheinen
            nicht als Rückstand, nicht in Erinnerungen und nicht im Mahnwesen. Nebenkostenabrechnung und Steuer rechnen
            weiter aus den Buchungen. Später änderbar am Mietverhältnis mit „Konto führen ab …“.
          </p>
          <label className="flex items-start gap-2.5 text-sm">
            <input type="radio" name={`${basis}-wahl`} checked={wahl === "monat"} onChange={() => setWahl("monat")} className="mt-0.5 size-4 accent-akzent" />
            <span>
              <span className="font-medium">ab einem Monat</span>
              <span className="block text-xs text-gedaempft">Vorgabe: der laufende Monat ({formatiereDatum(vorgabe)}).</span>
            </span>
          </label>
          <label className="flex items-start gap-2.5 text-sm">
            <input type="radio" name={`${basis}-wahl`} checked={wahl === "beginn"} onChange={() => setWahl("beginn")} className="mt-0.5 size-4 accent-akzent" />
            <span>
              <span className="font-medium">ab Mietbeginn</span>
              <span className="block text-xs text-gedaempft">Alle Monate seit {formatiereDatum(beginn)} zählen; fehlende Zahlungen erscheinen als Rückstand.</span>
            </span>
          </label>
          {wahl === "monat" ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Formularfeld id={`${basis}-ab`} beschriftung="Konto führen ab" hinweis="Es zählt der ganze Monat dieses Tages." fehler={fehler.kontoAb}>
                <Eingabefeld id={`${basis}-ab`} type="date" name="kontoAb" defaultValue={datumZuEingabe(vorgabe)} />
              </Formularfeld>
              <Formularfeld
                id={`${basis}-anfang`}
                beschriftung="Anfangsstand (optional)"
                hinweis="Rückstand zu diesem Tag als Betrag (z. B. 120), ein Guthaben mit Minus (z. B. −50)."
                fehler={fehler.kontoAnfangssaldo}
              >
                <Eingabefeld id={`${basis}-anfang`} name="kontoAnfangssaldo" inputMode="decimal" autoComplete="off" />
              </Formularfeld>
            </div>
          ) : (
            <input type="hidden" name="kontoAb" value="" />
          )}
        </fieldset>
      )}
    </div>
  );
}
