"use client";

// Vorschlag für einen lesbaren Titel unter dem Titelfeld (Paket „dokumente2“, Regel in `src/lib/dokumente/titel.ts`). Er rechnet
// mit Kategorie, Datum, Rolle, Ort und Datei des Formulars mit. Das Feld bleibt leer, bis jemand tippt oder „Vorschlag
// übernehmen“ drückt; bleibt es leer, nimmt der Server denselben Vorschlag. Getipptes wird nur auf Knopfdruck ersetzt.

import { useEffect, useRef, useState } from "react";
import type { FeldDefinition } from "@/components/formular/typen";
import { Button } from "@/components/ui/button";
import { setzeFeldwert } from "@/components/ui/auswahl-fenster";
import { schlageTitelVor, type TitelVorschlag as Vorschlag } from "@/lib/dokumente/titel";

type Stand = { vorschlag: Vorschlag | null; titel: string };

export function TitelVorschlag({ feld, ort, orte, kategorie, dateiname }: { feld: string } & NonNullable<FeldDefinition["titelVorschlag"]>) {
  const ref = useRef<HTMLDivElement>(null);
  const [stand, setStand] = useState<Stand>({ vorschlag: null, titel: "" });

  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const wert = (name: string) => {
      const el = form.elements.namedItem(name);
      return el && "value" in el ? String(el.value ?? "") : "";
    };
    const rechne = () => {
      const dateien = form.querySelector<HTMLInputElement>("input[type='file'][name='datei']")?.files;
      // Mehrere Fotos werden ein PDF mit nichtssagendem Namen; der Server rechnet dann ebenso ohne Dateinamen.
      const datei = dateiname ?? (dateien?.length === 1 ? dateien[0].name : null);
      const mitDatei = dateiname !== undefined || (dateien?.length ?? 0) > 0;
      const gewaehlterOrt = orte ? (orte[wert("ort")] ?? null) : (ort ?? null);
      const bereit = mitDatei && (!orte || gewaehlterOrt !== null);
      setStand({
        titel: wert(feld),
        vorschlag: bereit
          ? schlageTitelVor({ kategorie: kategorie ?? wert("kategorie"), datum: wert("datum") || null, abrechnungsRolle: wert("abrechnungsRolle") || null, dateiname: datei, ort: gewaehlterOrt })
          : null,
      });
    };
    rechne();
    // Das Datei-Feld schreibt seine Auswahl nach dem eigenen Ereignis fest: danach noch einmal lesen.
    const spaeter = () => {
      rechne();
      setTimeout(rechne, 0);
    };
    form.addEventListener("input", spaeter);
    form.addEventListener("change", spaeter);
    return () => {
      form.removeEventListener("input", spaeter);
      form.removeEventListener("change", spaeter);
    };
  }, [feld, ort, orte, kategorie, dateiname]);

  const uebernimm = (titel: string) => {
    const el = ref.current?.closest("form")?.elements.namedItem(feld);
    if (el instanceof HTMLInputElement) setzeFeldwert(el, titel);
  };
  const { vorschlag, titel } = stand;
  const zeilen = [vorschlag?.titel, vorschlag?.zweiter].filter((t): t is string => !!t && t !== titel.trim());
  return (
    <div ref={ref} aria-live="polite" data-testid="titel-vorschlag">
      {zeilen.length > 0 && (
        <ul className="flex flex-col gap-1.5 rounded-lg border border-rand bg-flaeche-2/60 px-3 py-2 text-xs">
          {zeilen.map((t, i) => (
            <li key={t} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <span className="min-w-0 [overflow-wrap:anywhere]">
                <span className="text-gedaempft">{i === 0 && t === vorschlag?.titel ? "Vorschlag: " : "Dateiname: "}</span>
                <span className="font-medium">{t}</span>
              </span>
              <Button type="button" variante="sekundaer" groesse="klein" onClick={() => uebernimm(t)}>
                {i === 0 && t === vorschlag?.titel ? "Vorschlag übernehmen" : "Dateinamen übernehmen"}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
