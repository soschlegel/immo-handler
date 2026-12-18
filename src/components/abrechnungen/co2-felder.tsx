"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { co2AnteilVorschlag } from "@/lib/abrechnung";
import { formatiereEuro, leseEuro } from "@/lib/geld";
import type { Co2Vorlage, Co2Werte } from "./felder";

/**
 * CO2-Kosten im Formular der Abrechnung: Kosten, Anteil des Vermieters in % und €, Messdienst. Der Betrag wird
 * live aus Kosten × Prozent vorgeschlagen (Platzhalter), ein eingegebener Betrag hat Vorrang. Ist als Grundlage
 * eine Hausgeld-Abrechnung mit CO2-Werten gewählt, werden deren Werte zum Übernehmen angeboten.
 */
export function Co2Felder({ start, vorlagen, fehler }: { start: Co2Werte; vorlagen: Co2Vorlage[]; fehler: Record<string, string> }) {
  const [werte, setWerte] = useState(start);
  const [grundlageId, setGrundlageId] = useState("");
  const wurzel = useRef<HTMLFieldSetElement>(null);
  const basis = useId();

  // Gewählte Grundlage aus der Auswahl des Formulars lesen (ungesteuertes Feld).
  useEffect(() => {
    const auswahl = wurzel.current?.closest("form")?.querySelector<HTMLSelectElement>("select[name='grundlageId']");
    if (!auswahl) return;
    const lies = () => setGrundlageId(auswahl.value);
    lies();
    auswahl.addEventListener("change", lies);
    return () => auswahl.removeEventListener("change", lies);
  }, []);

  const setze = (teil: Partial<Co2Werte>) => setWerte((w) => ({ ...w, ...teil }));
  const prozent = werte.co2AnteilProzent.trim().replace(",", ".");
  const vorschlag = co2AnteilVorschlag(leseEuro(werte.co2Kosten), prozent === "" ? null : prozent);
  const vorlage = vorlagen.find((v) => v.id === grundlageId);
  const vorlageAnders =
    vorlage &&
    (["messdienst", "co2Kosten", "co2AnteilProzent", "co2Anteil"] as const).some((k) => vorlage[k] !== werte[k]);

  const feld = (name: keyof Co2Werte, beschriftung: string, extra: { platzhalter?: string; hinweis?: string; dezimal?: boolean } = {}) => (
    <Formularfeld id={`${basis}-${name}`} beschriftung={beschriftung} hinweis={extra.hinweis} fehler={fehler[name]}>
      <Eingabefeld
        name={name}
        value={werte[name]}
        onChange={(e) => setze({ [name]: e.target.value })}
        inputMode={extra.dezimal ? "decimal" : undefined}
        placeholder={extra.platzhalter}
        autoComplete="off"
      />
    </Formularfeld>
  );

  return (
    <fieldset ref={wurzel} className="flex flex-col gap-3 rounded-lg border border-rand p-3">
      <legend className="px-1 text-sm font-medium">CO2-Kosten</legend>
      <p className="text-xs text-gedaempft">
        Aus der Heizkostenabrechnung des Messdienstes. Bei Nebenkosten wird der Anteil des Vermieters vom Ergebnis abgezogen,
        bei Hausgeld ist er nur Angabe.
      </p>
      {vorlage && vorlageAnders && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-flaeche-2/60 px-3 py-2 text-sm">
          <span>
            {vorlage.titel}: {vorlage.co2Kosten && `CO2-Kosten ${vorlage.co2Kosten} €`}
            {vorlage.co2AnteilProzent && `, Anteil ${vorlage.co2AnteilProzent} %`}
          </span>
          <Button
            variante="geist"
            groesse="klein"
            onClick={() =>
              setWerte({
                messdienst: vorlage.messdienst,
                co2Kosten: vorlage.co2Kosten,
                co2AnteilProzent: vorlage.co2AnteilProzent,
                co2Anteil: vorlage.co2Anteil,
              })
            }
          >
            Werte übernehmen
          </Button>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {feld("co2Kosten", "CO2-Kosten gesamt (€)", { platzhalter: "0,00", dezimal: true })}
        {feld("co2AnteilProzent", "Anteil Vermieter (%)", { platzhalter: "z. B. 40", dezimal: true })}
        {feld("co2Anteil", "Anteil Vermieter (€)", {
          platzhalter: vorschlag !== null ? formatiereEuro(vorschlag).replace(/\s?€$/, "") : "aus Kosten × %",
          hinweis: vorschlag !== null ? `Vorschlag ${formatiereEuro(vorschlag)}; leer lassen, um ihn zu übernehmen` : "Leer: Kosten × Prozent",
          dezimal: true,
        })}
        {feld("messdienst", "Messdienst", { platzhalter: "z. B. Metrona" })}
      </div>
    </fieldset>
  );
}
