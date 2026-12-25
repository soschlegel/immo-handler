"use client";

// Nachweise in der Prüfmaske „Als Mieter übernehmen“ (Paket „interessenten“): je Nachweis, ob er ans Mietverhältnis geht und wann er dort
// zu löschen ist. Vorgabe ein Jahr nach Mietbeginn; der Tag folgt dem Feld „Beginn“ derselben Maske.

import { useId, useState } from "react";
import { useFeldWert } from "@/components/formular/feld-wert";
import { Auswahl } from "@/components/ui/auswahl";
import { Eingabefeld } from "@/components/ui/eingabefeld";
import { Formularfeld } from "@/components/ui/formularfeld";
import { formatiereDatum, leseDatum } from "@/lib/datum";
import { UNTERLAGE_TEXT, type NachweisWahl, type UnterlageArt } from "@/lib/interessenten/arten";
import { nachweisFrist } from "@/lib/interessenten/regeln";

export interface UebernahmeNachweis {
  id: string;
  art: UnterlageArt;
  /** „PDF“ oder „Foto“ */
  typ: string;
  am: string;
}

function Nachweis({ n, i, frist, fehler }: { n: UebernahmeNachweis; i: number; frist: string | null; fehler: Record<string, string> }) {
  const [wahl, setWahl] = useState<NachweisWahl>("JAHR");
  const basis = useId();
  return (
    <li className="grid gap-3 px-3 py-3 sm:grid-cols-2">
      <input type="hidden" name={`nachweise.${i}.id`} value={n.id} />
      <div className="min-w-0 text-sm sm:col-span-2">
        <span className="font-medium">{UNTERLAGE_TEXT[n.art]}</span>
        <span className="block text-xs text-gedaempft">
          {n.typ}, hochgeladen am {n.am} Uhr
        </span>
      </div>
      <Formularfeld id={`${basis}-wahl`} beschriftung="Was soll damit geschehen?" fehler={fehler[`nachweise.${i}.wahl`]}>
        <Auswahl
          name={`nachweise.${i}.wahl`}
          value={wahl}
          onChange={(e) => setWahl(e.target.value as NachweisWahl)}
          optionen={[
            { wert: "JAHR", text: `übernehmen, löschen ab ${frist ?? "einem Jahr nach Mietbeginn"}` },
            { wert: "DATUM", text: "übernehmen, anderes Löschdatum" },
            { wert: "OHNE", text: "übernehmen, ohne Löschdatum" },
            { wert: "NICHT", text: "nicht übernehmen" },
          ]}
        />
      </Formularfeld>
      {wahl === "DATUM" && (
        <Formularfeld id={`${basis}-datum`} beschriftung="Löschen ab" pflicht fehler={fehler[`nachweise.${i}.loeschenAb`]}>
          <Eingabefeld type="date" name={`nachweise.${i}.loeschenAb`} />
        </Formularfeld>
      )}
      {wahl === "NICHT" && <p className="self-end pb-2 text-xs text-gedaempft">Bleibt am Interessenten und ist dort zum Löschen vorgemerkt.</p>}
    </li>
  );
}

export function NachweiseUebernehmen({ nachweise, selbstauskunft, fehler }: { nachweise: UebernahmeNachweis[]; /** Es gibt Antworten für die Niederschrift */ selbstauskunft: boolean; fehler: Record<string, string> }) {
  const [ref, beginnText] = useFeldWert<HTMLDivElement>("beginn");
  const beginn = beginnText ? leseDatum(beginnText) : null;
  const frist = beginn ? formatiereDatum(nachweisFrist(beginn)) : null;
  return (
    <div ref={ref} className="flex flex-col gap-3" data-testid="nachweise-uebernehmen">
      <p className="lesebreite text-sm text-gedaempft">
        {selbstauskunft && "Die Antworten der Selbstauskunft werden zu einem PDF am Mietverhältnis und verschwinden danach hier. "}
        {nachweise.length > 0 && "Nachweise hängen danach als Dokumente am Mietverhältnis. "}
        Alles davon ist geschützt: nie für Mieter sichtbar, keine Texterkennung, keine KI, nicht in der Suche. Am Löschdatum erinnert die App, gelöscht wird nur durch Sie.
      </p>
      {nachweise.length > 0 && (
        <ul className="divide-y divide-rand rounded-lg border border-rand">
          {nachweise.map((n, i) => (
            <Nachweis key={n.id} n={n} i={i} frist={frist} fehler={fehler} />
          ))}
        </ul>
      )}
    </div>
  );
}
