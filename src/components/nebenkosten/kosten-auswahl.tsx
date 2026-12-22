"use client";

// Auswahl von Kostenquellen (Posten der Hausgeldabrechnung, Ausgabe-Buchungen) mit vorgeschlagener Kostenart
// (Paket „nebenkosten“). Übernommen wird nur, was angekreuzt ist; „verknüpft“ heißt: ein gleichartiger Posten ist
// schon da und bekommt die Herkunft, statt doppelt zu zählen.

import { DatenFormular } from "@/components/formular/daten-formular";
import type { Aktion } from "@/components/formular/typen";
import { Auswahl } from "@/components/ui/auswahl";
import { KOSTENART_OPTIONEN } from "./felder";

export interface KostenZeile {
  id: string;
  /** „grundlage“ oder „buchungen“ (Name der Liste im Formular) */
  liste: "grundlage" | "buchungen";
  titel: string;
  unter: string;
  betrag: string;
  anteil: string | null;
  kostenart: number | null;
  verknuepfen: boolean;
}

export function KostenAuswahl({
  zeilen,
  aktion,
  versteckt,
  absenden = "Ausgewählte übernehmen",
}: {
  zeilen: KostenZeile[];
  aktion: Aktion;
  versteckt: Record<string, string>;
  absenden?: string;
}) {
  const index = { grundlage: 0, buchungen: 0 };
  const mitIndex = zeilen.map((z) => ({ ...z, i: index[z.liste]++ }));
  return (
    <DatenFormular
      aktion={aktion}
      felder={[]}
      versteckt={versteckt}
      absenden={absenden}
      rueckmeldung="Übernommen"
      zusatz={(fehler) => (
        <ul className="flex flex-col divide-y divide-rand rounded-lg border border-rand sm:col-span-2" aria-label="Kosten zur Auswahl">
          {mitIndex.map((z) => {
            const name = `${z.liste}.${z.i}`;
            const fehlerText = fehler[`${name}.kostenart`] ?? fehler[`${name}.id`];
            return (
              <li key={`${z.liste}-${z.id}`} className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center">
                <input type="hidden" name={`${name}.id`} value={z.id} />
                <input type="hidden" name={`${name}.an`} value="nein" />
                <label className="flex min-w-0 flex-1 items-start gap-2.5 text-sm">
                  <input type="checkbox" name={`${name}.an`} value="on" defaultChecked className="mt-0.5 size-4 shrink-0 accent-akzent" />
                  <span className="min-w-0">
                    <span className="font-medium">{z.titel}</span>
                    <span className="block text-xs text-gedaempft">
                      {z.unter} · {z.betrag}
                      {z.anteil && ` · Anteil Mieter ${z.anteil}`}
                      {z.verknuepfen && " · gleichartiger Posten vorhanden: wird verknüpft, nicht doppelt"}
                    </span>
                    {fehlerText && (
                      <span role="alert" className="block text-xs font-medium text-fehler">
                        {fehlerText}
                      </span>
                    )}
                  </span>
                </label>
                <Auswahl
                  aria-label={`Kostenart für ${z.titel}`}
                  name={`${name}.kostenart`}
                  optionen={KOSTENART_OPTIONEN}
                  leer="Kostenart wählen"
                  defaultValue={z.kostenart ? String(z.kostenart) : ""}
                  className="sm:w-56"
                />
              </li>
            );
          })}
        </ul>
      )}
    />
  );
}
