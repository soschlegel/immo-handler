"use client";

// Mieter im Formular des Mietverhältnisses: Name, Kontakt und Anrede in Schreiben (Paket „schreiben2“), mit der fertigen
// Anredezeile aller Mieter zur Kontrolle. Regeln der Anrede: src/lib/schreiben/anrede.ts.

import { Plus, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Auswahl } from "@/components/ui/auswahl";
import { Button } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { anredeZeile, MIETER_ANREDE_TEXT, MIETER_ANREDEN, nachnameAus, type BriefMieter, type MieterAnrede } from "@/lib/schreiben/anrede";

export interface MieterWerte {
  /** Id eines vorhandenen Mieters; leer bei neuen. Bleibt beim Speichern erhalten (Mieter-Zugang). */
  id: string;
  name: string;
  email: string;
  telefon: string;
  anrede: string;
  anredeNachname: string;
  anredeFrei: string;
  /** Paket „interessenten“: Vertragsdaten, nur für die Verwaltung */
  geburtsdatum: string;
  bisherigeAnschrift: string;
}

const LEER: MieterWerte = { id: "", name: "", email: "", telefon: "", anrede: "", anredeNachname: "", anredeFrei: "", geburtsdatum: "", bisherigeAnschrift: "" };
const ANREDE_OPTIONEN = MIETER_ANREDEN.map((a) => ({ wert: a, text: a === "FREI" ? "Eigene Anredezeile" : MIETER_ANREDE_TEXT[a] }));

const alsMieter = (w: Pick<MieterWerte, "name" | "anrede" | "anredeNachname" | "anredeFrei">): BriefMieter => ({ ...w, anrede: (w.anrede || null) as MieterAnrede | null });

export function MieterListe({ start, fehler }: { start: MieterWerte[]; fehler: Record<string, string> }) {
  const naechster = useRef(start.length || 1);
  const [zeilen, setZeilen] = useState(() => (start.length ? start : [LEER]).map((werte, schluessel) => ({ schluessel, werte })));
  const [stand, setStand] = useState<BriefMieter[]>(() => (start.length ? start : [LEER]).map(alsMieter));
  const rahmen = useRef<HTMLFieldSetElement>(null);
  const basis = useId();

  // Vorschau und abhängige Felder folgen den Eingaben; die Felder selbst bleiben beim Formular.
  const lies = () => {
    const wert = (i: number, feld: string) => rahmen.current?.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="mieter.${i}.${feld}"]`)?.value ?? "";
    setStand(zeilen.map((_, i) => alsMieter({ name: wert(i, "name"), anrede: wert(i, "anrede"), anredeNachname: wert(i, "anredeNachname"), anredeFrei: wert(i, "anredeFrei") })));
  };
  const lesen = useRef(lies);
  useEffect(() => {
    lesen.current = lies;
  });
  useEffect(() => lesen.current(), [zeilen]);

  const vorschau = stand.some((m) => m.name.trim() || m.anredeFrei?.trim()) ? anredeZeile(stand) : null;
  return (
    <fieldset ref={rahmen} className="flex flex-col gap-3" onInput={lies} onChange={lies}>
      <legend className="sr-only">
        Mieter<span className="ml-0.5 text-fehler" aria-hidden>*</span>
      </legend>
      {fehler.mieter && (
        <p role="alert" className="text-xs font-medium text-fehler">
          {fehler.mieter}
        </p>
      )}
      {zeilen.map(({ schluessel, werte }, i) => {
        const anrede = stand[i]?.anrede ?? null;
        return (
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
              <Formularfeld id={`${basis}-${schluessel}-anrede`} beschriftung="Anrede in Schreiben" fehler={fehler[`mieter.${i}.anrede`]}>
                <Auswahl name={`mieter.${i}.anrede`} defaultValue={werte.anrede} optionen={ANREDE_OPTIONEN} leer="Keine Angabe" />
              </Formularfeld>
              {(anrede === "HERR" || anrede === "FRAU") && (
                <Formularfeld
                  id={`${basis}-${schluessel}-nachname`}
                  beschriftung="Nachname für die Anrede"
                  hinweis={`Leer = aus dem Namen${stand[i]?.name.trim() ? `: „${nachnameAus(stand[i].name)}“` : ""}`}
                  fehler={fehler[`mieter.${i}.anredeNachname`]}
                >
                  <Eingabefeld name={`mieter.${i}.anredeNachname`} defaultValue={werte.anredeNachname} autoComplete="off" />
                </Formularfeld>
              )}
              {anrede === "FREI" && (
                <div className="sm:col-span-2">
                  <Formularfeld id={`${basis}-${schluessel}-frei`} beschriftung="Eigene Anredezeile" pflicht hinweis="Gilt für das ganze Schreiben, auch bei mehreren Mietern." fehler={fehler[`mieter.${i}.anredeFrei`]}>
                    <Eingabefeld name={`mieter.${i}.anredeFrei`} defaultValue={werte.anredeFrei} placeholder="Sehr geehrte Familie Muster" autoComplete="off" />
                  </Formularfeld>
                </div>
              )}
              <Formularfeld id={`${basis}-${schluessel}-geburtsdatum`} beschriftung="Geburtsdatum" hinweis="Für den Mietvertrag" fehler={fehler[`mieter.${i}.geburtsdatum`]}>
                <Eingabefeld type="date" name={`mieter.${i}.geburtsdatum`} defaultValue={werte.geburtsdatum} />
              </Formularfeld>
              <div className="sm:col-span-2">
                <Formularfeld id={`${basis}-${schluessel}-anschrift`} beschriftung="Bisherige Anschrift" hinweis="Für den Mietvertrag. Der Mieter sieht beides nicht." fehler={fehler[`mieter.${i}.bisherigeAnschrift`]}>
                  <Eingabefeld name={`mieter.${i}.bisherigeAnschrift`} defaultValue={werte.bisherigeAnschrift} autoComplete="off" />
                </Formularfeld>
              </div>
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
        );
      })}
      {vorschau && (
        <p className="text-sm text-gedaempft" aria-live="polite" data-testid="anrede-vorschau">
          Anrede in Schreiben: <span className="font-medium text-text">„{vorschau}“</span>
        </p>
      )}
      <div>
        <Button variante="geist" groesse="klein" onClick={() => setZeilen((z) => [...z, { schluessel: naechster.current++, werte: LEER }])}>
          <Plus aria-hidden />
          Weiteren Mieter hinzufügen
        </Button>
      </div>
    </fieldset>
  );
}
