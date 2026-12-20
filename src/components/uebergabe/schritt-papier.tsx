"use client";

// Abschluss ohne am Gerät gezeichnete Unterschriften: Die Unterschriften liegen auf Papier vor (z. B. ein altes
// Papierprotokoll, das ein Assistent über MCP eingetragen hat). Gespeichert wird erst beim Abschließen.

import { useId } from "react";
import { FELD_KLASSEN } from "@/components/ui/felder";
import { cn } from "@/lib/cn";
import { GROSS, GrosseEingabe, GrosserText, GrossesFeld } from "./aufnahme-teile";

export interface PapierWerte {
  aktiv: boolean;
  hinweis: string;
  /** „JJJJ-MM-TT“; leer = Datum der Übergabe */
  am: string;
  dokumentId: string;
}

export function PapierUmschalter({ werte, setWerte }: { werte: PapierWerte; setWerte: (w: PapierWerte) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-rand bg-flaeche p-4">
      <input
        type="checkbox"
        className="mt-1 size-5 shrink-0 accent-akzent"
        checked={werte.aktiv}
        onChange={(e) => setWerte({ ...werte, aktiv: e.target.checked })}
      />
      <span>
        <span className="font-semibold">Unterschriften liegen auf Papier vor</span>
        <span className="mt-0.5 block text-sm text-gedaempft">
          Für ein schon auf Papier unterschriebenes Protokoll: abschließen ohne Unterschriften am Gerät. Im PDF steht dann „Auf Papier
          unterschrieben am …“.
        </span>
      </span>
    </label>
  );
}

export function PapierAngaben({
  werte,
  setWerte,
  dokumente,
  feldFehler,
}: {
  werte: PapierWerte;
  setWerte: (w: PapierWerte) => void;
  dokumente: { id: string; titel: string }[];
  feldFehler: Record<string, string>;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-rand bg-flaeche p-4">
      <GrossesFeld
        id={`${id}-hinweis`}
        beschriftung="Hinweis zu den Unterschriften (Pflicht)"
        hinweis="z. B. „Unterschrieben von Vera Vermieter und Anna Müller, Original im Ordner Mietverhältnisse.“"
        fehler={feldFehler.hinweis}
      >
        <GrosserText id={`${id}-hinweis`} rows={3} value={werte.hinweis} onChange={(e) => setWerte({ ...werte, hinweis: e.target.value })} />
      </GrossesFeld>
      <GrossesFeld id={`${id}-am`} beschriftung="Unterschrieben am" hinweis="Leer = Datum der Übergabe" fehler={feldFehler.am}>
        <GrosseEingabe id={`${id}-am`} type="date" value={werte.am} onChange={(e) => setWerte({ ...werte, am: e.target.value })} />
      </GrossesFeld>
      <GrossesFeld
        id={`${id}-dokument`}
        beschriftung="Scan des Papierprotokolls (optional)"
        hinweis={dokumente.length === 0 ? "Am Mietverhältnis gibt es noch kein Dokument. Den Scan dort hochladen, dann erscheint er hier." : "Dokument am Mietverhältnis"}
        fehler={feldFehler.dokumentId}
      >
        <select
          id={`${id}-dokument`}
          className={cn(FELD_KLASSEN, GROSS)}
          value={werte.dokumentId}
          onChange={(e) => setWerte({ ...werte, dokumentId: e.target.value })}
        >
          <option value="">– kein Dokument –</option>
          {dokumente.map((d) => (
            <option key={d.id} value={d.id}>
              {d.titel}
            </option>
          ))}
        </select>
      </GrossesFeld>
    </div>
  );
}
