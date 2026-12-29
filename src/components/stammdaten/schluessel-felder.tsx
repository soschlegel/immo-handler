"use client";

// Schlüssel der Einheit im Formular „Einheit anlegen“ bzw. „bearbeiten“ (Paket „schluessel“): Zeilen aus Art und Anzahl. Ohne Zeile geht eine
// leere mit, damit das Entfernen der letzten Art gespeichert wird.

import { Plus, Trash2 } from "lucide-react";
import { useId, useRef, useState } from "react";
import { FormularAbschnitt } from "@/components/formular/formular-abschnitt";
import { FormularSeite, type FormularSeiteProps } from "@/components/formular/formular-seite";
import { meldeAenderung } from "@/components/formular/melde-aenderung";
import { Button } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { SCHLUESSEL_ANKER } from "@/lib/formular/adresse";
import { MAX_SCHLUESSEL, schluesselText, type Schluesselangabe } from "@/lib/schluessel";

export interface SchluesselVorschlagWerte {
  /** „Übergabeprotokoll vom 01.03.2024“ */
  quelle: string;
  schluessel: Schluesselangabe[];
}

function SchluesselFelder({ start, vorschlag, fehler }: { start: Schluesselangabe[]; vorschlag: SchluesselVorschlagWerte | null; fehler: Record<string, string> }) {
  const basis = useId();
  const rahmen = useRef<HTMLDivElement>(null);
  const naechste = useRef(start.length);
  const [zeilen, setZeilen] = useState(() => start.map((z, id) => ({ id, art: z.art, anzahl: String(z.anzahl) })));
  const neu = (art: string, anzahl: string) => ({ id: naechste.current++, art, anzahl });
  const setze = (liste: typeof zeilen) => {
    setZeilen(liste);
    meldeAenderung(rahmen.current);
  };
  const leer = zeilen.every((z) => !z.art.trim() && !z.anzahl.trim());
  return (
    <div ref={rahmen} className="flex flex-col gap-3" data-testid="schluessel-felder">
      {fehler.schluessel && (
        <p role="alert" className="text-xs font-medium text-fehler">
          {fehler.schluessel}
        </p>
      )}
      {zeilen.length === 0 && <input type="hidden" name="schluessel.0.art" value="" />}
      {zeilen.map((z, i) => (
        <div key={z.id} className="grid grid-cols-[minmax(0,1fr)_5.5rem_auto] items-start gap-3">
          <Formularfeld id={`${basis}-${z.id}-art`} beschriftung={`Schlüssel ${i + 1}`} fehler={fehler[`schluessel.${i}.art`]}>
            <Eingabefeld name={`schluessel.${i}.art`} value={z.art} onChange={(e) => setZeilen((alt) => alt.map((x) => (x.id === z.id ? { ...x, art: e.target.value } : x)))} placeholder="z. B. Haustür" autoComplete="off" />
          </Formularfeld>
          <Formularfeld id={`${basis}-${z.id}-anzahl`} beschriftung="Anzahl" fehler={fehler[`schluessel.${i}.anzahl`]}>
            <Eingabefeld name={`schluessel.${i}.anzahl`} value={z.anzahl} onChange={(e) => setZeilen((alt) => alt.map((x) => (x.id === z.id ? { ...x, anzahl: e.target.value } : x)))} inputMode="numeric" autoComplete="off" />
          </Formularfeld>
          <div className="pt-7">
            <Button variante="geist" groesse="icon" aria-label={`Schlüssel ${i + 1} entfernen`} title={`Schlüssel ${i + 1} entfernen`} onClick={() => setze(zeilen.filter((x) => x.id !== z.id))}>
              <Trash2 aria-hidden />
            </Button>
          </div>
        </div>
      ))}
      {vorschlag && leer && (
        <div className="flex flex-col items-start gap-2 rounded-lg border border-rand bg-flaeche-2/40 p-3 text-sm">
          <p>
            {vorschlag.quelle}: {schluesselText(vorschlag.schluessel)}
          </p>
          <Button variante="sekundaer" groesse="klein" onClick={() => setze(vorschlag.schluessel.map((s) => neu(s.art, String(s.anzahl))))}>
            Schlüssel übernehmen
          </Button>
        </div>
      )}
      {zeilen.length < MAX_SCHLUESSEL && (
        <div>
          <Button variante="sekundaer" groesse="klein" onClick={() => setze([...zeilen, neu("", "")])}>
            <Plus aria-hidden />
            Schlüssel hinzufügen
          </Button>
        </div>
      )}
    </div>
  );
}

/** Formularseite der Einheit: Felder aus Definitionen, darunter die Schlüssel. */
export function EinheitFormularSeite({ schluessel = [], vorschlag = null, ...seite }: Omit<FormularSeiteProps, "zusatz"> & { schluessel?: Schluesselangabe[]; vorschlag?: SchluesselVorschlagWerte | null }) {
  return (
    <FormularSeite
      {...seite}
      zusatz={(fehler) => (
        <FormularAbschnitt anker={SCHLUESSEL_ANKER} titel="Schlüssel" beschreibung="Vorschlag für neue Vertragsbedingungen und Übergabeprotokolle; dort bleibt er änderbar.">
          {/* Neuer Stand vom Server (nach einem Konflikt): Zeilen neu aufbauen */}
          <SchluesselFelder key={JSON.stringify(schluessel)} start={schluessel} vorschlag={vorschlag} fehler={fehler} />
        </FormularAbschnitt>
      )}
    />
  );
}
