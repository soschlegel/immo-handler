"use client";

import { Plus, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { KontoAbFrage } from "@/components/mietkonto/konto-ab-frage";
import { FormularAbschnitt } from "./formular-abschnitt";
import { MietzeitFrage, type MietzeitFrageDaten } from "./mietzeit-frage";
import { FormularSeite, type FormularSeiteProps } from "./formular-seite";

export interface MieterWerte {
  /** Id eines vorhandenen Mieters; leer bei neuen. Bleibt beim Speichern erhalten (Mieter-Zugang). */
  id: string;
  name: string;
  email: string;
  telefon: string;
}

const LEER: MieterWerte = { id: "", name: "", email: "", telefon: "" };

function MieterListe({ start, fehler }: { start: MieterWerte[]; fehler: Record<string, string> }) {
  const naechster = useRef(start.length || 1);
  const [zeilen, setZeilen] = useState(() =>
    (start.length ? start : [LEER]).map((werte, schluessel) => ({ schluessel, werte })),
  );
  const basis = useId();

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="sr-only">
        Mieter<span className="ml-0.5 text-fehler" aria-hidden>*</span>
      </legend>
      {fehler.mieter && (
        <p role="alert" className="text-xs font-medium text-fehler">
          {fehler.mieter}
        </p>
      )}
      {zeilen.map(({ schluessel, werte }, i) => (
        <div key={schluessel} className="relative rounded-lg border border-rand bg-flaeche-2/40 p-3">
          <input type="hidden" name={`mieter.${i}.id`} value={werte.id} />
          <div className="grid gap-3 sm:grid-cols-3">
            <Formularfeld id={`${basis}-${schluessel}-name`} beschriftung="Name" pflicht fehler={fehler[`mieter.${i}.name`]}>
              <Eingabefeld name={`mieter.${i}.name`} defaultValue={werte.name} autoComplete="off" />
            </Formularfeld>
            <Formularfeld id={`${basis}-${schluessel}-email`} beschriftung="E-Mail" fehler={fehler[`mieter.${i}.email`]}>
              <Eingabefeld type="email" name={`mieter.${i}.email`} defaultValue={werte.email} autoComplete="off" />
            </Formularfeld>
            <Formularfeld id={`${basis}-${schluessel}-telefon`} beschriftung="Telefon" fehler={fehler[`mieter.${i}.telefon`]}>
              <Eingabefeld type="tel" name={`mieter.${i}.telefon`} defaultValue={werte.telefon} autoComplete="off" />
            </Formularfeld>
          </div>
          {zeilen.length > 1 && (
            <button
              type="button"
              onClick={() => setZeilen((z) => z.filter((x) => x.schluessel !== schluessel))}
              aria-label={`Mieter ${i + 1} entfernen`}
              className="absolute top-1.5 right-1.5 rounded-md p-1 text-gedaempft hover:bg-flaeche-2 hover:text-text"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          )}
        </div>
      ))}
      <div>
        <Button
          variante="geist"
          groesse="klein"
          onClick={() => setZeilen((z) => [...z, { schluessel: naechster.current++, werte: LEER }])}
        >
          <Plus aria-hidden />
          Weiteren Mieter hinzufügen
        </Button>
      </div>
    </fieldset>
  );
}

/**
 * Formularseite zum Anlegen oder Bearbeiten eines Mietverhältnisses samt Mietern. `kontoAbFrage` (Paket „einstieg2“):
 * Rückfrage „Mietkonto führen ab“ bei einem Beginn vor mehr als einem Monat; Vorgabe beim Anlegen (ohne `baseVersion`),
 * beim Bearbeiten nicht (dort gilt „Konto führen ab …“ am Mietkonto).
 */
export function MietverhaeltnisFormular({ mieter, kontoAbFrage, mietzeit, ...props }: Omit<FormularSeiteProps, "zusatz"> & { mieter: MieterWerte[]; kontoAbFrage?: boolean; mietzeit?: MietzeitFrageDaten }) {
  const frage = kontoAbFrage ?? props.versteckt?.baseVersion === undefined;
  return (
    <FormularSeite
      {...props}
      // Paket „kaution2“: über den Feldern, also direkt bei Beginn und Ende (erster Abschnitt)
      vorspann={mietzeit && mietzeit.abrechnungen.length > 0 ? <MietzeitFrage daten={mietzeit} mitBeginn /> : undefined}
      zusatz={(fehler) => (
        <>
          {frage && <KontoAbFrage fehler={fehler} />}
          <FormularAbschnitt titel="Mieter">
            <MieterListe start={mieter} fehler={fehler} />
          </FormularAbschnitt>
        </>
      )}
    />
  );
}
