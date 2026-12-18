"use client";

import { Plus, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { FormularDialog, type FormularDialogProps } from "@/components/formular/formular-dialog";
import { Button } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { leseEuroMitVorzeichen, summenAusPosten } from "@/lib/abrechnung";
import { formatiereEuro, leseEuro } from "@/lib/geld";
import { Co2Felder } from "./co2-felder";
import type { Co2Vorlage, Co2Werte, PostenWerte } from "./felder";

const LEER: PostenWerte = { bezeichnung: "", betrag: "", umlagefaehig: false, schluessel: "" };

function PostenListe({ start, fehler }: { start: PostenWerte[]; fehler: Record<string, string> }) {
  const naechster = useRef(start.length);
  const [zeilen, setZeilen] = useState(() => start.map((werte, schluessel) => ({ schluessel, werte })));
  const basis = useId();

  const setze = (schluessel: number, teil: Partial<PostenWerte>) =>
    setZeilen((z) => z.map((x) => (x.schluessel === schluessel ? { ...x, werte: { ...x.werte, ...teil } } : x)));

  const summen = summenAusPosten(
    zeilen.flatMap(({ werte }) => {
      const cent = leseEuroMitVorzeichen(werte.betrag, leseEuro);
      return cent === null ? [] : [{ betragCent: cent, umlagefaehig: werte.umlagefaehig }];
    }),
  );

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-2 text-sm font-medium">Posten</legend>
      {zeilen.length === 0 && <p className="text-sm text-gedaempft">Noch keine Posten. Summen lassen sich auch direkt eingeben.</p>}
      {zeilen.map(({ schluessel, werte }, i) => (
        <div key={schluessel} className="relative rounded-lg border border-rand bg-flaeche-2/40 p-3 pr-9">
          {werte.id && <input type="hidden" name={`posten.${i}.id`} value={werte.id} />}
          {werte.herkunft && <p className="mb-2 truncate text-xs text-gedaempft">aus „{werte.herkunft}“</p>}
          <div className="grid gap-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <Formularfeld id={`${basis}-${schluessel}-b`} beschriftung="Bezeichnung" pflicht fehler={fehler[`posten.${i}.bezeichnung`]}>
              <Eingabefeld
                name={`posten.${i}.bezeichnung`}
                value={werte.bezeichnung}
                onChange={(e) => setze(schluessel, { bezeichnung: e.target.value })}
                autoComplete="off"
              />
            </Formularfeld>
            <Formularfeld id={`${basis}-${schluessel}-betrag`} beschriftung="Betrag (€)" pflicht fehler={fehler[`posten.${i}.betrag`]}>
              <Eingabefeld
                name={`posten.${i}.betrag`}
                inputMode="decimal"
                placeholder="0,00"
                value={werte.betrag}
                onChange={(e) => setze(schluessel, { betrag: e.target.value })}
                autoComplete="off"
              />
            </Formularfeld>
            <Formularfeld id={`${basis}-${schluessel}-s`} beschriftung="Schlüssel" fehler={fehler[`posten.${i}.schluessel`]}>
              <Eingabefeld
                name={`posten.${i}.schluessel`}
                placeholder="z. B. MEA"
                value={werte.schluessel}
                onChange={(e) => setze(schluessel, { schluessel: e.target.value })}
                autoComplete="off"
              />
            </Formularfeld>
          </div>
          <label className="mt-2.5 inline-flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name={`posten.${i}.umlagefaehig`}
              checked={werte.umlagefaehig}
              onChange={(e) => setze(schluessel, { umlagefaehig: e.target.checked })}
              className="size-4 accent-akzent"
            />
            umlagefähig
          </label>
          <button
            type="button"
            onClick={() => setZeilen((z) => z.filter((x) => x.schluessel !== schluessel))}
            aria-label={`Posten ${i + 1} entfernen`}
            className="absolute top-1.5 right-1.5 rounded-md p-1 text-gedaempft hover:bg-flaeche-2 hover:text-text"
          >
            <X className="size-3.5" aria-hidden />
          </button>
        </div>
      ))}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          variante="geist"
          groesse="klein"
          onClick={() => setZeilen((z) => [...z, { schluessel: naechster.current++, werte: LEER }])}
        >
          <Plus aria-hidden />
          Posten hinzufügen
        </Button>
        {zeilen.length > 0 && (
          <p className="text-xs text-gedaempft tabular-nums" aria-live="polite">
            Summe {formatiereEuro(summen.gesamtCent)} · umlagefähig {formatiereEuro(summen.umlagefaehigCent)} · nicht
            umlagefähig {formatiereEuro(summen.nichtUmlagefaehigCent)}
          </p>
        )}
      </div>
    </fieldset>
  );
}

const CO2_LEER: Co2Werte = { messdienst: "", co2Kosten: "", co2AnteilProzent: "", co2Anteil: "" };

/** Dialog zum Anlegen oder Bearbeiten einer Abrechnung samt CO2-Kosten und Posten. */
export function AbrechnungDialog({
  posten,
  co2 = CO2_LEER,
  co2Vorlagen = [],
  ...props
}: Omit<FormularDialogProps, "zusatz"> & { posten: PostenWerte[]; co2?: Co2Werte; co2Vorlagen?: Co2Vorlage[] }) {
  return (
    <FormularDialog
      {...props}
      zusatz={(fehler) => (
        <>
          <Co2Felder start={co2} vorlagen={co2Vorlagen} fehler={fehler} />
          <PostenListe start={posten} fehler={fehler} />
        </>
      )}
    />
  );
}
